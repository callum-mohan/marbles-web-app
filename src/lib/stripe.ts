import { STRIPE_SECRET_KEY } from 'astro:env/server';
import Stripe from 'stripe';
import type { Db } from './db/client';
import { cancelOrder, getPendingOrders, markOrderPaid, type PendingOrder, type PlacedOrder } from './db/orders';
import { describeSelection } from './product';

/** Checkout Sessions can't expire sooner than 30 minutes; reserved stock is held until then. */
const SESSION_LIFETIME_SECONDS = 30 * 60;
/** An order without a session may still be getting one from a concurrent request; leave it alone this long. */
const SESSIONLESS_GRACE_MS = 2 * 60 * 1000;

let stripe: Stripe | undefined;

/** True when payments go to Stripe's test mode, where no real money moves. */
export const isTestMode = () => STRIPE_SECRET_KEY?.startsWith('sk_test_') ?? false;

/** Null when STRIPE_SECRET_KEY isn't set. */
export function getStripe(): Stripe | null {
	if (!STRIPE_SECRET_KEY) return null;
	stripe ??= new Stripe(STRIPE_SECRET_KEY);
	return stripe;
}

/** A hosted Stripe Checkout page for a pending order. Card payments only, so payment is confirmed immediately. */
export function createCheckoutSession(
	stripe: Stripe,
	order: PlacedOrder,
	{ email, origin }: { email: string; origin: string },
): Promise<Stripe.Checkout.Session> {
	return stripe.checkout.sessions.create(
		{
			mode: 'payment',
			allowed_payment_method_types: ['card'],
			client_reference_id: order.id,
			metadata: { orderId: order.id },
			customer_email: email,
			line_items: order.items.map((item) => {
				const description = describeSelection(item.selection).join(', ');
				return {
					quantity: item.quantity,
					price_data: {
						currency: 'gbp',
						unit_amount: item.unitPrice,
						product_data: { name: item.productName, ...(description && { description }) },
					},
				};
			}),
			shipping_options: [
				{
					shipping_rate_data: {
						type: 'fixed_amount',
						display_name: order.delivery === 0 ? 'Free delivery' : 'Standard delivery',
						fixed_amount: { amount: order.delivery, currency: 'gbp' },
					},
				},
			],
			success_url: `${origin}/orders/${order.id}`,
			cancel_url: `${origin}/checkout`,
			expires_at: Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS,
		},
		{ idempotencyKey: `checkout-session-${order.id}` },
	);
}

/** True once Stripe has the money (or none was due). */
export function isPaid(session: Stripe.Checkout.Session): boolean {
	return session.status === 'complete' && session.payment_status !== 'unpaid';
}

/**
 * Brings a pending order in line with its Stripe Checkout Session: marks it paid, or cancels it and releases its
 * stock once the session has expired. With `abandon`, an open session is expired first (the customer has come back
 * to checkout instead of paying), so its stock is released straight away.
 */
export async function settleOrder(
	stripe: Stripe,
	db: Db,
	order: PendingOrder,
	{ abandon = false } = {},
): Promise<'paid' | 'cancelled' | 'pending'> {
	const sessionId = order.stripeCheckoutSessionId;
	if (!sessionId) {
		// Creating the session failed part-way. Wait in case another request is still attaching one.
		if (abandon && Date.now() - order.createdAt.getTime() > SESSIONLESS_GRACE_MS) {
			await cancelOrder(db, order.id, null);
			return 'cancelled';
		}
		return 'pending';
	}

	let session = await stripe.checkout.sessions.retrieve(sessionId);
	if (session.status === 'open' && abandon) {
		try {
			session = await stripe.checkout.sessions.expire(sessionId);
		} catch {
			// The customer may have just completed payment; go by the session's latest state.
			session = await stripe.checkout.sessions.retrieve(sessionId);
		}
	}
	if (isPaid(session)) {
		await markOrderPaid(db, order.id, sessionId);
		return 'paid';
	}
	if (session.status === 'expired') {
		await cancelOrder(db, order.id, sessionId);
		return 'cancelled';
	}
	return 'pending';
}

/** Settles each of the user's pending orders, abandoning unpaid ones so their stock is released. */
export async function settlePendingOrders(stripe: Stripe, db: Db, userId: string): Promise<void> {
	for (const order of await getPendingOrders(db, userId)) {
		try {
			await settleOrder(stripe, db, order, { abandon: true });
		} catch (error) {
			console.error(`Failed to settle order ${order.id}`, error);
		}
	}
}
