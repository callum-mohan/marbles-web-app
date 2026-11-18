import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { DELIVERY_FEE, FREE_DELIVERY_THRESHOLD } from '../checkout';
import type { Selection } from '../product';
import type { Db } from './client';
import {
	cartItems,
	carts,
	orderItems,
	orders,
	productColours,
	productFinishes,
	productPackSizes,
	productSizes,
	products,
	productVariants,
} from './schema';

export class CheckoutError extends Error {
	constructor(
		readonly reason: 'empty' | 'stock' | 'retry',
		message: string,
	) {
		super(message);
	}
}

export interface DeliveryAddress {
	name: string;
	addressLine1: string;
	addressLine2: string | null;
	town: string;
	postcode: string;
}

export interface PlacedOrderItem {
	productName: string;
	selection: Selection;
	/** Integer pence per pack. */
	unitPrice: number;
	quantity: number;
}

export interface PlacedOrder {
	id: string;
	subtotal: number;
	delivery: number;
	total: number;
	items: PlacedOrderItem[];
}

/** Postgres error code, looking through the wrappers added by drizzle. */
export function pgError(error: unknown): { code?: string; constraint?: string } {
	let current = error;
	while (current instanceof Error) {
		if ('code' in current && typeof current.code === 'string') {
			return { code: current.code, constraint: (current as { constraint?: string }).constraint };
		}
		current = current.cause;
	}
	return {};
}

/**
 * Turns the user's cart into a `pending` order and reserves its stock, in a single atomic statement.
 * Prices come from the catalogue, never from the browser. Lines whose options no longer match the product
 * (hidden by the cart page too) are skipped. If any variant lacks the stock, the stock check constraint aborts
 * the whole statement, so nothing is ordered or reserved. The cart itself is left alone until payment.
 */
export async function placeOrder(
	db: Db,
	{ orderId, userId, email, address }: { orderId: string; userId: string; email: string; address: DeliveryAddress },
): Promise<PlacedOrder> {
	let rows: {
		subtotal: number;
		delivery: number;
		total: number;
		product_name: string;
		selection: Selection;
		unit_price: number;
		quantity: number;
	}[];
	try {
		const result = await db.execute(sql`
			with lines as (
				select
					ci.id as line_id,
					v.id as variant_id,
					ci.pack_size_id,
					ci.quantity,
					coalesce(pk.quantity, 1) as pack_quantity,
					(p.base_price + coalesce(s.price_delta, 0)) * coalesce(pk.quantity, 1) as unit_price,
					p.id as product_id,
					p.name as product_name,
					jsonb_strip_nulls(jsonb_build_object(
						'size', s.label, 'colour', c.label, 'packSize', pk.label, 'finish', f.label
					)) as selection
				from ${carts} cart
				join ${cartItems} ci on ci.cart_id = cart.id
				join ${productVariants} v on v.id = ci.variant_id
				join ${products} p on p.id = v.product_id
				left join ${productSizes} s on s.id = v.size_id
				left join ${productColours} c on c.id = v.colour_id
				left join ${productFinishes} f on f.id = v.finish_id
				left join ${productPackSizes} pk on pk.id = ci.pack_size_id
				where cart.user_id = ${userId}
					-- Same rule as isValidSelection(): one value for each option the product offers.
					and (v.size_id is not null) = exists (select 1 from ${productSizes} where product_id = p.id)
					and (v.colour_id is not null) = exists (select 1 from ${productColours} where product_id = p.id)
					and (v.finish_id is not null) = exists (select 1 from ${productFinishes} where product_id = p.id)
					and (ci.pack_size_id is not null) = exists (select 1 from ${productPackSizes} where product_id = p.id)
			),
			totals as (
				select subtotal, case when subtotal >= ${FREE_DELIVERY_THRESHOLD} then 0 else ${DELIVERY_FEE} end as delivery
				from (select sum(unit_price * quantity)::int as subtotal from lines) sums
				where subtotal is not null
			),
			new_order as (
				insert into ${orders} (
					id, user_id, email, customer_name, address_line1, address_line2, town, postcode, subtotal, delivery, total
				)
				select
					${orderId}::uuid, ${userId}::uuid, ${email}, ${address.name}, ${address.addressLine1}, ${address.addressLine2},
					${address.town}, ${address.postcode}, subtotal, delivery, subtotal + delivery
				from totals
				returning id, subtotal, delivery, total
			),
			new_items as (
				insert into ${orderItems} (
					order_id, variant_id, pack_size_id, pack_quantity, product_id, product_name, selection, unit_price, quantity
				)
				select
					(select id from new_order), variant_id, pack_size_id, pack_quantity, product_id, product_name, selection,
					unit_price, quantity
				from lines
				where exists (select 1 from new_order)
				order by line_id
				returning id, product_name, selection, unit_price, quantity
			),
			reserved as (
				update ${productVariants} v
				set stock = v.stock - needed.units
				from (select variant_id, sum(quantity * pack_quantity)::int as units from lines group by variant_id) needed
				where v.id = needed.variant_id and exists (select 1 from new_order)
				returning v.id
			)
			select o.subtotal, o.delivery, o.total, i.product_name, i.selection, i.unit_price, i.quantity
			from new_order o cross join new_items i
			order by i.id
		`);
		rows = result.rows as typeof rows;
	} catch (error) {
		const { code, constraint } = pgError(error);
		if (code === '23514' && constraint === 'product_variants_stock_nonnegative') {
			throw new CheckoutError('stock', 'Sorry, some items in your cart have just sold out. Please review your cart.');
		}
		if (code === '40P01' || code === '40001') {
			throw new CheckoutError('retry', 'The shop was busy. Please try again.');
		}
		throw error;
	}

	const [first] = rows;
	if (!first) throw new CheckoutError('empty', 'Your cart is empty.');
	return {
		id: orderId,
		subtotal: first.subtotal,
		delivery: first.delivery,
		total: first.total,
		items: rows.map((row) => ({
			productName: row.product_name,
			selection: row.selection,
			unitPrice: row.unit_price,
			quantity: row.quantity,
		})),
	};
}

/** Links a pending order to its Stripe Checkout Session. False if the order is no longer pending. */
export async function attachCheckoutSession(db: Db, orderId: string, sessionId: string): Promise<boolean> {
	const updated = await db
		.update(orders)
		.set({ stripeCheckoutSessionId: sessionId })
		.where(and(eq(orders.id, orderId), eq(orders.status, 'pending')))
		.returning({ id: orders.id });
	return updated.length > 0;
}

/**
 * Marks a pending order as paid and removes the ordered lines from the customer's cart.
 * Safe to call more than once (e.g. from both the webhook and the confirmation page).
 */
export async function markOrderPaid(db: Db, orderId: string, sessionId: string): Promise<boolean> {
	const result = await db.execute<{ id: string }>(sql`
		with paid as (
			update ${orders}
			set status = 'paid', paid_at = now(), updated_at = now()
			where id = ${orderId} and stripe_checkout_session_id = ${sessionId} and status = 'pending'
			returning id, user_id
		),
		removed as (
			delete from ${cartItems} ci
			using ${carts} cart, ${orderItems} oi, paid
			where cart.id = ci.cart_id and cart.user_id = paid.user_id and oi.order_id = paid.id
				and ci.variant_id = oi.variant_id and ci.pack_size_id is not distinct from oi.pack_size_id
			returning ci.id
		)
		select id from paid
	`);
	return result.rows.length > 0;
}

/**
 * Cancels a pending order and returns its reserved stock. Only matches an order linked to `sessionId`
 * (or, when null, one that never got a Stripe session). Safe to call more than once.
 */
export async function cancelOrder(db: Db, orderId: string, sessionId: string | null): Promise<boolean> {
	const result = await db.execute<{ id: string }>(sql`
		with cancelled as (
			update ${orders}
			set status = 'cancelled', updated_at = now()
			where id = ${orderId} and status = 'pending'
				and stripe_checkout_session_id is not distinct from ${sessionId}
			returning id
		),
		restocked as (
			update ${productVariants} v
			set stock = v.stock + released.units
			from (
				select variant_id, sum(quantity * pack_quantity)::int as units
				from ${orderItems}
				where order_id = ${orderId} and variant_id is not null
				group by variant_id
			) released
			where v.id = released.variant_id and exists (select 1 from cancelled)
			returning v.id
		)
		select id from cancelled
	`);
	return result.rows.length > 0;
}

export type PendingOrder = Pick<typeof orders.$inferSelect, 'id' | 'stripeCheckoutSessionId' | 'createdAt'>;

export function getPendingOrders(db: Db, userId: string): Promise<PendingOrder[]> {
	return db
		.select({ id: orders.id, stripeCheckoutSessionId: orders.stripeCheckoutSessionId, createdAt: orders.createdAt })
		.from(orders)
		.where(and(eq(orders.userId, userId), eq(orders.status, 'pending')))
		.orderBy(desc(orders.createdAt));
}

export type OrderStatus = (typeof orders.$inferSelect)['status'];

export interface OrderSummary {
	id: string;
	status: OrderStatus;
	createdAt: Date;
	/** Integer pence. */
	total: number;
	/** Packs ordered across all lines. */
	itemCount: number;
}

/** The customer's orders, newest first, optionally only the latest `limit`. */
export function getOrderSummaries(db: Db, userId: string, limit?: number): Promise<OrderSummary[]> {
	const query = db
		.select({
			id: orders.id,
			status: orders.status,
			createdAt: orders.createdAt,
			total: orders.total,
			itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
		})
		.from(orders)
		.leftJoin(orderItems, eq(orderItems.orderId, orders.id))
		.where(eq(orders.userId, userId))
		.groupBy(orders.id)
		.orderBy(desc(orders.createdAt), desc(orders.id))
		.$dynamic();
	return limit === undefined ? query : query.limit(limit);
}

export function countOrders(db: Db, userId: string): Promise<number> {
	return db.$count(orders, eq(orders.userId, userId));
}

export type Order = typeof orders.$inferSelect & { items: (typeof orderItems.$inferSelect)[] };

/** The order if it belongs to the user, with its items. */
export async function getUserOrder(db: Db, userId: string, orderId: string): Promise<Order | null> {
	const [orderRows, itemRows] = await db.batch([
		db
			.select()
			.from(orders)
			.where(and(eq(orders.id, orderId), eq(orders.userId, userId))),
		db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.id)),
	]);
	const [order] = orderRows;
	return order ? { ...order, items: itemRows } : null;
}
