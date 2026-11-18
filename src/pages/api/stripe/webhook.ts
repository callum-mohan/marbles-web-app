import { STRIPE_WEBHOOK_SECRET } from 'astro:env/server';
import type { APIRoute } from 'astro';
import type Stripe from 'stripe';
import { UUID } from '../../../lib/checkout';
import { getDb } from '../../../lib/db/client';
import { cancelOrder, markOrderPaid } from '../../../lib/db/orders';
import { getStripe, isPaid } from '../../../lib/stripe';

export const prerender = false;

/**
 * Stripe calls this when a Checkout Session completes or expires. Register it in the Stripe dashboard for the
 * `checkout.session.completed` and `checkout.session.expired` events. Handlers are idempotent, since Stripe can
 * deliver an event more than once.
 */
export const POST: APIRoute = async ({ request }) => {
	const stripe = getStripe();
	if (!stripe || !STRIPE_WEBHOOK_SECRET) return new Response('Stripe webhooks are not configured.', { status: 503 });

	const signature = request.headers.get('stripe-signature');
	if (!signature) return new Response('Missing signature.', { status: 400 });

	let event: Stripe.Event;
	try {
		event = await stripe.webhooks.constructEventAsync(await request.text(), signature, STRIPE_WEBHOOK_SECRET);
	} catch {
		return new Response('Invalid signature.', { status: 400 });
	}

	if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.expired') {
		const session = event.data.object;
		const orderId = session.client_reference_id;
		if (orderId && UUID.test(orderId)) {
			const db = getDb();
			if (isPaid(session)) await markOrderPaid(db, orderId, session.id);
			else if (session.status === 'expired') await cancelOrder(db, orderId, session.id);
		}
	}
	return new Response(null, { status: 204 });
};
