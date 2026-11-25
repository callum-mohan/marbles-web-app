/**
 * Demo customers for lectures, rehearsals and e2e tests. Creates three Neon Auth accounts that share the password in
 * DEMO_PASSWORD, gives each a fulfilled order and adds their reviews, so product pages have reviews to show and the
 * demo customer can write one. Safe to re-run. Refuses to run against the production (main) branch.
 *
 * Needs DATABASE_URL and DEMO_PASSWORD (.env) and NEON_AUTH_BASE_URL (.dev.vars) for the same Neon branch.
 * Usage: `npm run db:seed:demo`.
 */
import { config } from 'dotenv';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../../src/lib/db/schema';
import { reviewAuthorName } from '../../src/lib/reviews';
import { DEMO_CUSTOMERS, type DemoCustomer } from './demo-customers';

config({ path: ['.env', '.dev.vars'], quiet: true });

/** Neon branch id of production (`main`). */
const PRODUCTION_BRANCH_ID = 'br-shiny-credit-za8np9zx';
/** Neon Auth accepts server-side calls from localhost on non-production branches. */
const ORIGIN = 'http://localhost:4321';

type Db = NodePgDatabase<typeof schema>;

function requireEnv(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set. See .env.example and .dev.vars.example.`);
	return value;
}

/** Signs the customer up with Neon Auth, or finds the existing account. Returns the user id. */
async function ensureUser(db: Db, authUrl: string, password: string, customer: DemoCustomer): Promise<string> {
	const findId = async () => {
		// neon_auth is owned by Neon Auth, so its columns aren't in the Drizzle schema.
		const { rows } = await db.execute<{ id: string }>(
			sql`select id from neon_auth."user" where lower(email) = lower(${customer.email})`,
		);
		return rows[0]?.id;
	};

	const existing = await findId();
	if (existing) return existing;

	const response = await fetch(new URL('sign-up/email', authUrl.endsWith('/') ? authUrl : `${authUrl}/`), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
		body: JSON.stringify({ name: customer.name, email: customer.email, password }),
	});
	if (!response.ok) {
		throw new Error(`Couldn't create ${customer.email}: ${response.status} ${await response.text()}`);
	}
	const id = await findId();
	if (!id)
		throw new Error(
			`${customer.email} was created but isn't in neon_auth.user. Is NEON_AUTH_BASE_URL for this branch?`,
		);
	console.log(`Created ${customer.name} <${customer.email}>`);
	return id;
}

/** Adds one fulfilled order for whichever of the customer's products they haven't already bought. */
async function ensureOrder(db: Db, userId: string, customer: DemoCustomer): Promise<void> {
	const alreadyBought = await db
		.selectDistinct({ productId: schema.orderItems.productId })
		.from(schema.orderItems)
		.innerJoin(schema.orders, eq(schema.orders.id, schema.orderItems.orderId))
		.where(and(eq(schema.orders.userId, userId), inArray(schema.orders.status, ['paid', 'fulfilled'])));
	const owned = new Set(alreadyBought.map((row) => row.productId));
	const missing = customer.bought.filter((id) => !owned.has(id));
	if (missing.length === 0) return;

	const products = await db
		.select({ id: schema.products.id, name: schema.products.name, price: schema.products.basePrice })
		.from(schema.products)
		.where(inArray(schema.products.id, missing));
	if (products.length !== missing.length) throw new Error('Demo products are missing. Run `npm run db:seed` first.');

	const subtotal = products.reduce((sum, p) => sum + p.price, 0);
	// Inserted as already fulfilled, so no stock is reserved and Stripe isn't involved.
	await db.transaction(async (tx) => {
		const [order] = await tx
			.insert(schema.orders)
			.values({
				userId,
				status: 'fulfilled',
				email: customer.email,
				customerName: customer.name,
				addressLine1: '1 Demo Street',
				town: 'London',
				postcode: 'SW1A 1AA',
				subtotal,
				delivery: 0,
				total: subtotal,
				paidAt: new Date(),
			})
			.returning({ id: schema.orders.id });
		await tx.insert(schema.orderItems).values(
			products.map((p) => ({
				orderId: order.id,
				productId: p.id,
				productName: p.name,
				unitPrice: p.price,
				quantity: 1,
			})),
		);
	});
}

async function ensureReviews(db: Db, userId: string, customer: DemoCustomer): Promise<void> {
	for (const review of customer.reviews) {
		const values = { ...review, userId, authorName: reviewAuthorName(customer.name) };
		await db
			.insert(schema.productReviews)
			.values(values)
			.onConflictDoUpdate({
				target: [schema.productReviews.productId, schema.productReviews.userId],
				// Re-running restores the demo review, including any edits made in a rehearsal, so it never shows as edited.
				set: {
					rating: values.rating,
					title: values.title,
					body: values.body,
					authorName: values.authorName,
					updatedAt: sql`${schema.productReviews.createdAt}`,
				},
			});
	}
}

async function main() {
	const url = requireEnv('DATABASE_URL');
	const authUrl = requireEnv('NEON_AUTH_BASE_URL');
	const password = requireEnv('DEMO_PASSWORD');

	const pool = new pg.Pool({ connectionString: url, max: 1 });
	const db = drizzle(pool, { schema });
	try {
		const { rows } = await db.execute<{ branch: string | null }>(
			sql`select current_setting('neon.branch_id', true) as branch`,
		);
		if (rows[0]?.branch === PRODUCTION_BRANCH_ID) {
			throw new Error(
				'DATABASE_URL points at the production branch (main). Demo data is for dev and preview branches.',
			);
		}

		for (const customer of DEMO_CUSTOMERS) {
			const userId = await ensureUser(db, authUrl, password, customer);
			await ensureOrder(db, userId, customer);
			await ensureReviews(db, userId, customer);
		}
		console.log(`Demo data ready on ${rows[0]?.branch ?? 'this branch'}. Sign in as ${DEMO_CUSTOMERS[0].email}.`);
	} finally {
		await pool.end();
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});
