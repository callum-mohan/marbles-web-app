import { and, asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type CartItem, MAX_QUANTITY, type Selection } from '../product';
import type { Db } from './client';
import {
	cartItems,
	carts,
	productColours,
	productFinishes,
	productPackSizes,
	productSizes,
	productVariants,
} from './schema';

export class CartError extends Error {
	constructor(
		readonly reason: 'unavailable' | 'stock',
		message: string,
	) {
		super(message);
	}
}

export interface CartLineInput {
	productId: string;
	selection: Selection;
}

/** Returns the cart's lines in the shape the browser uses (product id + option labels). */
export async function getCartItems(db: Db, cartId: string | null): Promise<CartItem[]> {
	if (!cartId) return [];
	return toCartItems(await cartItemsQuery(db, cartId));
}

function cartItemsQuery(db: Db, cartId: string) {
	const size = alias(productSizes, 'size');
	const colour = alias(productColours, 'colour');
	const finish = alias(productFinishes, 'finish');
	const pack = alias(productPackSizes, 'pack');
	return db
		.select({
			productId: productVariants.productId,
			quantity: cartItems.quantity,
			size: size.label,
			colour: colour.label,
			finish: finish.label,
			packSize: pack.label,
		})
		.from(cartItems)
		.innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
		.leftJoin(size, eq(size.id, productVariants.sizeId))
		.leftJoin(colour, eq(colour.id, productVariants.colourId))
		.leftJoin(finish, eq(finish.id, productVariants.finishId))
		.leftJoin(pack, eq(pack.id, cartItems.packSizeId))
		.where(eq(cartItems.cartId, cartId))
		.orderBy(asc(cartItems.id));
}

type CartItemRow = Awaited<ReturnType<typeof cartItemsQuery>>[number];

function toCartItems(rows: CartItemRow[]): CartItem[] {
	return rows.map(({ productId, quantity, ...labels }) => {
		const selection: Selection = {};
		for (const [key, value] of Object.entries(labels)) if (value !== null) selection[key as keyof Selection] = value;
		return { productId, selection, quantity };
	});
}

/** Touches the user's cart if it exists, otherwise creates it. Returns its id. */
export async function ensureUserCart(db: Db, userId: string): Promise<string> {
	const [cart] = await db
		.insert(carts)
		.values({ userId })
		.onConflictDoUpdate({ target: carts.userId, set: { updatedAt: new Date() } })
		.returning({ id: carts.id });
	return cart.id;
}

export async function findUserCartId(db: Db, userId: string): Promise<string | null> {
	const [cart] = await db.select({ id: carts.id }).from(carts).where(eq(carts.userId, userId));
	return cart?.id ?? null;
}

/**
 * Moves the lines of a legacy anonymous cart into the user's cart (adding quantities, capped at
 * MAX_QUANTITY) and deletes the anonymous cart. Carts that already belong to a user are left alone.
 * Stock isn't re-checked here; the cart page flags lines that exceed it.
 */
export async function mergeAnonymousCart(db: Db, anonymousCartId: string, userId: string): Promise<void> {
	await db.execute(sql`
		with anonymous as (
			-- The row lock makes a concurrent merge of the same cart wait, then find nothing to merge.
			select id from ${carts} where id = ${anonymousCartId} and user_id is null for update
		),
		target as (
			insert into ${carts} (user_id) values (${userId})
			on conflict (user_id) do update set updated_at = now()
			returning id
		),
		merged as (
			insert into ${cartItems} (cart_id, variant_id, pack_size_id, quantity)
			select (select id from target), ci.variant_id, ci.pack_size_id, ci.quantity
			from ${cartItems} ci
			where ci.cart_id in (select id from anonymous)
			on conflict (cart_id, variant_id, pack_size_id)
				do update set quantity = least(${MAX_QUANTITY}, ${cartItems}.quantity + excluded.quantity)
		)
		delete from ${carts} where id in (select id from anonymous)
	`);
}

interface ResolvedLine {
	variantId: number;
	packSizeId: number | null;
	/** Single marbles per pack. */
	packQuantity: number;
	stock: number;
	/** Units of this variant used by the cart's *other* lines. */
	otherUnits: number;
	currentQuantity: number;
}

/**
 * Maps a product id + option labels to a variant and pack size, along with the stock information
 * needed to validate a change to that cart line. Single round trip.
 */
async function resolveLine(db: Db, cartId: string, { productId, selection }: CartLineInput): Promise<ResolvedLine> {
	const result = await db.execute<{
		variant_id: number;
		stock: number;
		pack_size_id: number | null;
		pack_quantity: number | null;
		pack_count: number;
		other_units: number;
		current_quantity: number;
	}>(sql`
		with variant as (
			select v.id, v.stock
			from ${productVariants} v
			left join ${productSizes} s on s.id = v.size_id
			left join ${productColours} c on c.id = v.colour_id
			left join ${productFinishes} f on f.id = v.finish_id
			where v.product_id = ${productId}
				and s.label is not distinct from ${selection.size ?? null}
				and c.label is not distinct from ${selection.colour ?? null}
				and f.label is not distinct from ${selection.finish ?? null}
		),
		pack as (
			select id, quantity from ${productPackSizes}
			where product_id = ${productId} and label = ${selection.packSize ?? null}
		)
		select
			variant.id as variant_id,
			variant.stock,
			(select id from pack) as pack_size_id,
			(select quantity from pack) as pack_quantity,
			(select count(*)::int from ${productPackSizes} where product_id = ${productId}) as pack_count,
			coalesce((
				select sum(ci.quantity * coalesce(p.quantity, 1))::int
				from ${cartItems} ci
				left join ${productPackSizes} p on p.id = ci.pack_size_id
				where ci.cart_id = ${cartId} and ci.variant_id = variant.id
					and ci.pack_size_id is distinct from (select id from pack)
			), 0) as other_units,
			coalesce((
				select ci.quantity from ${cartItems} ci
				where ci.cart_id = ${cartId} and ci.variant_id = variant.id
					and ci.pack_size_id is not distinct from (select id from pack)
			), 0) as current_quantity
		from variant
	`);

	const row = result.rows[0];
	const hasPackSizes = row && row.pack_count > 0;
	const packValid = row && (hasPackSizes ? row.pack_size_id !== null : selection.packSize === undefined);
	if (!row || !packValid) {
		throw new CartError('unavailable', 'Sorry, that option is no longer available.');
	}
	return {
		variantId: row.variant_id,
		packSizeId: row.pack_size_id,
		packQuantity: row.pack_quantity ?? 1,
		stock: row.stock,
		otherUnits: row.other_units,
		currentQuantity: row.current_quantity,
	};
}

function maxPacksFor(line: ResolvedLine): number {
	const available = Math.max(0, line.stock - line.otherUnits);
	return Math.min(MAX_QUANTITY, Math.floor(available / line.packQuantity));
}

function stockMessage(maxPacks: number): string {
	return maxPacks === 0 ? 'Sorry, that option is out of stock.' : `Sorry, only ${maxPacks} available.`;
}

/**
 * Writes a cart line and returns the updated cart.
 * Stock is checked but not reserved; placing an order (see orders.ts) re-checks and reserves it.
 */
async function writeLine(db: Db, cartId: string, line: ResolvedLine, quantity: number): Promise<CartItem[]> {
	const lineMatch = and(
		eq(cartItems.cartId, cartId),
		eq(cartItems.variantId, line.variantId),
		sql`${cartItems.packSizeId} is not distinct from ${line.packSizeId}`,
	);
	const write =
		quantity <= 0
			? db.delete(cartItems).where(lineMatch)
			: db
					.insert(cartItems)
					.values({ cartId, variantId: line.variantId, packSizeId: line.packSizeId, quantity })
					.onConflictDoUpdate({
						target: [cartItems.cartId, cartItems.variantId, cartItems.packSizeId],
						set: { quantity },
					});
	const [, rows] = await db.batch([write, cartItemsQuery(db, cartId)]);
	return toCartItems(rows);
}

export async function addItem(
	db: Db,
	cartId: string,
	input: CartLineInput & { quantity: number },
	{ clampToStock = false } = {},
): Promise<CartItem[]> {
	const line = await resolveLine(db, cartId, input);
	const max = maxPacksFor(line);
	let quantity = line.currentQuantity + input.quantity;
	if (quantity > max) {
		if (!clampToStock) {
			const remaining = Math.max(0, max - line.currentQuantity);
			throw new CartError(
				'stock',
				remaining === 0 && line.currentQuantity > 0
					? 'All available stock of that option is already in your cart.'
					: stockMessage(remaining),
			);
		}
		quantity = max;
	}
	if (quantity === line.currentQuantity) return getCartItems(db, cartId);
	return writeLine(db, cartId, line, quantity);
}

export async function setItemQuantity(
	db: Db,
	cartId: string,
	input: CartLineInput & { quantity: number },
): Promise<CartItem[]> {
	const line = await resolveLine(db, cartId, input);
	if (input.quantity > line.currentQuantity && input.quantity > maxPacksFor(line)) {
		throw new CartError('stock', stockMessage(maxPacksFor(line)));
	}
	return writeLine(db, cartId, line, input.quantity);
}

export async function clearCart(db: Db, cartId: string): Promise<CartItem[]> {
	await db.delete(cartItems).where(eq(cartItems.cartId, cartId));
	return [];
}
