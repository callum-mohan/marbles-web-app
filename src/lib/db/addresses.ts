import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import type { Db } from './client';
import { type DeliveryAddress, pgError } from './orders';
import { addresses } from './schema';

/** Most addresses a customer can keep in their address book. */
export const MAX_ADDRESSES = 10;

export interface SavedAddress extends DeliveryAddress {
	id: number;
	isDefault: boolean;
}

export class AddressError extends Error {
	constructor(
		readonly reason: 'not-found' | 'limit' | 'retry',
		message: string,
	) {
		super(message);
	}
}

const columns = {
	id: addresses.id,
	name: addresses.name,
	addressLine1: addresses.addressLine1,
	addressLine2: addresses.addressLine2,
	town: addresses.town,
	postcode: addresses.postcode,
	isDefault: addresses.isDefault,
};

const owned = (userId: string, id: number) => and(eq(addresses.id, id), eq(addresses.userId, userId));

/** Two requests both made an address the default at once; the partial unique index rejected one of them. */
async function retryOnDefaultConflict<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (error) {
		if (pgError(error).code === '23505')
			throw new AddressError('retry', 'Your address book was busy. Please try again.');
		throw error;
	}
}

/** The customer's addresses, default first, then most recently used or edited. */
export function getAddresses(db: Db, userId: string): Promise<SavedAddress[]> {
	return db
		.select(columns)
		.from(addresses)
		.where(eq(addresses.userId, userId))
		.orderBy(desc(addresses.isDefault), desc(addresses.updatedAt), asc(addresses.id));
}

export async function getAddress(db: Db, userId: string, id: number): Promise<SavedAddress | null> {
	const [row] = await db.select(columns).from(addresses).where(owned(userId, id));
	return row ?? null;
}

/**
 * Adds an address. It becomes the default when asked, or when the customer has no default yet.
 * An identical address that's already saved is reused instead of duplicated.
 */
export async function createAddress(
	db: Db,
	userId: string,
	address: DeliveryAddress,
	{ makeDefault = false }: { makeDefault?: boolean } = {},
): Promise<SavedAddress> {
	const existing = await db
		.select(columns)
		.from(addresses)
		.where(
			and(
				eq(addresses.userId, userId),
				eq(addresses.name, address.name),
				eq(addresses.addressLine1, address.addressLine1),
				sql`${addresses.addressLine2} is not distinct from ${address.addressLine2}`,
				eq(addresses.town, address.town),
				eq(addresses.postcode, address.postcode),
			),
		);
	if (existing[0]) {
		if (makeDefault && !existing[0].isDefault) await setDefaultAddress(db, userId, existing[0].id);
		return { ...existing[0], isDefault: existing[0].isDefault || makeDefault };
	}

	return retryOnDefaultConflict(async () => {
		const hasRoom = sql`(select count(*) from ${addresses} where user_id = ${userId}) < ${MAX_ADDRESSES}`;
		// A mapped type, because db.execute() needs a row type with an index signature.
		const insert = db.execute<Pick<SavedAddress, keyof SavedAddress>>(sql`
			insert into ${addresses} (user_id, name, address_line1, address_line2, town, postcode, is_default)
			select ${userId}::uuid, ${address.name}, ${address.addressLine1}, ${address.addressLine2}, ${address.town},
				${address.postcode},
				${makeDefault} or not exists (select 1 from ${addresses} where user_id = ${userId} and is_default)
			where ${hasRoom}
			returning id, name, address_line1 as "addressLine1", address_line2 as "addressLine2", town, postcode,
				is_default as "isDefault"
		`);
		const [, inserted] = makeDefault
			? await db.batch([
					db
						.update(addresses)
						.set({ isDefault: false })
						.where(and(eq(addresses.userId, userId), eq(addresses.isDefault, true), hasRoom)),
					insert,
				])
			: [null, await insert];
		const [row] = inserted.rows;
		if (!row) {
			throw new AddressError('limit', `You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
		}
		return row;
	});
}

export async function updateAddress(
	db: Db,
	userId: string,
	id: number,
	address: DeliveryAddress,
	{ makeDefault = false }: { makeDefault?: boolean } = {},
): Promise<void> {
	const updated = await db
		.update(addresses)
		.set({ ...address, updatedAt: new Date() })
		.where(owned(userId, id))
		.returning({ id: addresses.id });
	if (updated.length === 0) throw new AddressError('not-found', 'That address no longer exists.');
	if (makeDefault) await setDefaultAddress(db, userId, id);
}

/**
 * Makes the address the customer's default. Runs as one transaction that clears the old default first,
 * because the one-default-per-customer index is checked row by row.
 */
export async function setDefaultAddress(db: Db, userId: string, id: number): Promise<void> {
	await retryOnDefaultConflict(async () => {
		const [, updated] = await db.batch([
			db
				.update(addresses)
				.set({ isDefault: false })
				.where(
					and(
						eq(addresses.userId, userId),
						eq(addresses.isDefault, true),
						ne(addresses.id, id),
						sql`exists (select 1 from ${addresses} where id = ${id} and user_id = ${userId})`,
					),
				),
			db.update(addresses).set({ isDefault: true }).where(owned(userId, id)).returning({ id: addresses.id }),
		]);
		if (updated.length === 0) throw new AddressError('not-found', 'That address no longer exists.');
	});
}

/** Deletes the address. If it was the default, the most recently used remaining address becomes the default. */
export async function deleteAddress(db: Db, userId: string, id: number): Promise<void> {
	await retryOnDefaultConflict(() =>
		db.batch([
			db.delete(addresses).where(owned(userId, id)),
			db.execute(sql`
				update ${addresses} set is_default = true
				where id = (
					select id from ${addresses} where user_id = ${userId} order by updated_at desc, id limit 1
				)
				and not exists (select 1 from ${addresses} where user_id = ${userId} and is_default)
			`),
		]),
	);
}

/** Marks the address as just used, so it's listed first after the default. */
export async function touchAddress(db: Db, userId: string, id: number): Promise<void> {
	await db.update(addresses).set({ updatedAt: new Date() }).where(owned(userId, id));
}
