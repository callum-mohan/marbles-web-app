import { type ActionAPIContext, ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { authErrorMessage } from '../lib/auth/server';
import { normalisePostcode } from '../lib/checkout';
import {
	addItem,
	CartError,
	clearCart,
	ensureUserCart,
	findUserCartId,
	getCartItems,
	setItemQuantity,
} from '../lib/db/cart';
import { getDb } from '../lib/db/client';
import {
	attachCheckoutSession,
	CheckoutError,
	cancelOrder,
	type DeliveryAddress,
	placeOrder,
	saveAddress,
} from '../lib/db/orders';
import { type CartItem, MAX_QUANTITY } from '../lib/product';
import { createCheckoutSession, getStripe, settlePendingOrders } from '../lib/stripe';

const label = z.string().min(1).max(100);
const line = z.object({
	productId: z.string().min(1).max(100),
	selection: z.strictObject({
		size: label.optional(),
		colour: label.optional(),
		packSize: label.optional(),
		finish: label.optional(),
	}),
});
const quantity = z.number().int().min(1).max(MAX_QUANTITY);

function requireUser(context: ActionAPIContext, message = 'Please sign in to use your cart.') {
	const { user } = context.locals;
	if (!user) throw new ActionError({ code: 'UNAUTHORIZED', message });
	return user;
}

/** Runs a cart change against the signed-in user's cart, creating it on first use. */
async function withCart(
	context: ActionAPIContext,
	change: (cartId: string) => Promise<CartItem[]>,
): Promise<CartItem[]> {
	const cartId = await ensureUserCart(getDb(), requireUser(context).id);
	try {
		return await change(cartId);
	} catch (error) {
		if (error instanceof CartError) {
			throw new ActionError({ code: error.reason === 'stock' ? 'CONFLICT' : 'BAD_REQUEST', message: error.message });
		}
		throw error;
	}
}

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(254));

/** Astro passes an empty form field as null, so the type error needs the same message as an empty string. */
const requiredText = (message: string, max: number) => z.string({ error: message }).trim().min(1, message).max(max);

export const server = {
	auth: {
		signIn: defineAction({
			input: z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) }),
			handler: async (input, { locals }) => {
				const { error } = await locals.auth.signIn.email(input);
				if (error) throw new ActionError({ code: 'BAD_REQUEST', message: authErrorMessage(error) });
			},
		}),

		signUp: defineAction({
			input: z.object({
				name: z.string().trim().min(1, 'Enter your name.').max(100),
				email,
				password: z.string().min(8, 'Use at least 8 characters.').max(128),
			}),
			handler: async (input, { locals }) => {
				const { error } = await locals.auth.signUp.email(input);
				if (error) throw new ActionError({ code: 'BAD_REQUEST', message: authErrorMessage(error) });
			},
		}),
	},

	cart: {
		/** Guests have no cart. */
		get: defineAction({
			handler: async (_input, { locals }) => {
				if (!locals.user) return [];
				const db = getDb();
				return getCartItems(db, await findUserCartId(db, locals.user.id));
			},
		}),

		add: defineAction({
			input: line.extend({ quantity }),
			handler: (input, context) => withCart(context, (cartId) => addItem(getDb(), cartId, input)),
		}),

		/** A quantity of 0 removes the line. */
		setQuantity: defineAction({
			input: line.extend({ quantity: z.number().int().min(0).max(MAX_QUANTITY) }),
			handler: (input, context) => withCart(context, (cartId) => setItemQuantity(getDb(), cartId, input)),
		}),

		clear: defineAction({
			handler: async (_input, context) => {
				const db = getDb();
				const cartId = await findUserCartId(db, requireUser(context).id);
				return cartId ? clearCart(db, cartId) : [];
			},
		}),

		/** One-off migration of a cart saved in localStorage by older versions of the site. */
		import: defineAction({
			input: z.object({ items: z.array(line.extend({ quantity })).max(100) }),
			handler: (input, context) =>
				withCart(context, async (cartId) => {
					const db = getDb();
					for (const item of input.items) {
						try {
							await addItem(db, cartId, item, { clampToStock: true });
						} catch (error) {
							if (!(error instanceof CartError)) throw error;
						}
					}
					return getCartItems(db, cartId);
				}),
		}),
	},

	checkout: {
		/**
		 * Places a pending order for the signed-in user's cart (reserving its stock) and returns the URL of a
		 * Stripe Checkout page to pay for it. Submitted as a plain HTML form from /checkout.
		 */
		start: defineAction({
			accept: 'form',
			input: z.object({
				name: requiredText('Enter the recipient’s name.', 100),
				addressLine1: requiredText('Enter the first line of the address.', 100),
				addressLine2: z.string().trim().max(100).optional(),
				town: requiredText('Enter a town or city.', 60),
				postcode: z
					.string({ error: 'Enter a valid UK postcode.' })
					.max(20)
					.transform((value) => normalisePostcode(value) ?? '')
					.pipe(z.string().min(1, 'Enter a valid UK postcode.')),
				saveAddress: z.boolean(),
			}),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to check out.');
				const stripe = getStripe();
				if (!stripe) {
					throw new ActionError({ code: 'SERVICE_UNAVAILABLE', message: 'Payments aren’t set up on this site yet.' });
				}
				const db = getDb();
				const address: DeliveryAddress = {
					name: input.name,
					addressLine1: input.addressLine1,
					addressLine2: input.addressLine2 || null,
					town: input.town,
					postcode: input.postcode,
				};

				// Release stock held by earlier unpaid attempts first, so it's available to this order.
				await settlePendingOrders(stripe, db, user.id);
				await saveAddress(db, user.id, input.saveAddress ? address : null);

				let order: Awaited<ReturnType<typeof placeOrder>>;
				try {
					order = await placeOrder(db, { orderId: crypto.randomUUID(), userId: user.id, email: user.email, address });
				} catch (error) {
					if (error instanceof CheckoutError) {
						throw new ActionError({
							code: error.reason === 'empty' ? 'BAD_REQUEST' : 'CONFLICT',
							message: error.message,
						});
					}
					throw error;
				}

				const failed = () =>
					new ActionError({
						code: 'INTERNAL_SERVER_ERROR',
						message: 'We couldn’t start the payment. Please try again.',
					});
				let session: Awaited<ReturnType<typeof createCheckoutSession>>;
				try {
					session = await createCheckoutSession(stripe, order, { email: user.email, origin: context.url.origin });
				} catch (error) {
					console.error(`Failed to create a Checkout Session for order ${order.id}`, error);
					await cancelOrder(db, order.id, null);
					throw failed();
				}
				if (!session.url || !(await attachCheckoutSession(db, order.id, session.id))) {
					await stripe.checkout.sessions.expire(session.id).catch(() => undefined);
					await cancelOrder(db, order.id, null);
					throw failed();
				}
				return { url: session.url };
			},
		}),
	},
};
