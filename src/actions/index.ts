import { type ActionAPIContext, ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { authErrorMessage } from '../lib/auth/server';
import { normalisePostcode } from '../lib/checkout';
import {
	AddressError,
	createAddress,
	deleteAddress,
	getAddress,
	setDefaultAddress,
	touchAddress,
	updateAddress,
} from '../lib/db/addresses';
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
import { attachCheckoutSession, CheckoutError, cancelOrder, type DeliveryAddress, placeOrder } from '../lib/db/orders';
import { deleteReview, ReviewError, saveReview, setHelpfulVote } from '../lib/db/reviews';
import { addToWishlist, getWishlist, removeFromWishlist, WishlistError } from '../lib/db/wishlist';
import { type CartItem, MAX_QUANTITY } from '../lib/product';
import { MAX_REVIEW_BODY, MAX_REVIEW_TITLE, reviewAuthorName } from '../lib/reviews';
import { createCheckoutSession, getStripe, settlePendingOrders } from '../lib/stripe';

const productId = z.string().min(1).max(100);
const label = z.string().min(1).max(100);
const line = z.object({
	productId,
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

/** Text that may be left empty; an empty or blank value becomes null. */
const optionalText = (max: number, message?: string) =>
	z
		.string()
		.trim()
		.max(max, message)
		// Astro passes an empty field as null here, because the transform hides the optional from its form parser.
		.nullish()
		.transform((value) => value || null);

const addressFields = {
	name: requiredText('Enter the recipient’s name.', 100),
	addressLine1: requiredText('Enter the first line of the address.', 100),
	addressLine2: optionalText(100),
	town: requiredText('Enter a town or city.', 60),
	postcode: z
		.string({ error: 'Enter a valid UK postcode.' })
		.max(20)
		.transform((value) => normalisePostcode(value) ?? '')
		.pipe(z.string().min(1, 'Enter a valid UK postcode.')),
};
const deliveryAddress = z.object(addressFields);

const addressId = z.number({ error: 'Choose an address.' }).int().positive();

function addressActionError(error: unknown): never {
	if (error instanceof AddressError) {
		const code = { 'not-found': 'NOT_FOUND', limit: 'CONFLICT', retry: 'CONFLICT' } as const;
		throw new ActionError({ code: code[error.reason], message: error.message });
	}
	throw error;
}

/** Runs a change to the signed-in user's address book, turning its errors into action errors. */
async function withAddresses<T>(context: ActionAPIContext, change: (userId: string) => Promise<T>): Promise<T> {
	const user = requireUser(context, 'Please sign in to manage your addresses.');
	try {
		return await change(user.id);
	} catch (error) {
		addressActionError(error);
	}
}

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
			input: z
				.object({
					/** A saved address id, or "new" to use the address fields below. */
					addressId: z.union([z.literal('new'), z.coerce.number().int().positive()], {
						error: 'Choose a delivery address.',
					}),
					name: z.string().max(200).optional(),
					addressLine1: z.string().max(200).optional(),
					addressLine2: z.string().max(200).optional(),
					town: z.string().max(200).optional(),
					postcode: z.string().max(200).optional(),
					saveAddress: z.boolean(),
				})
				.superRefine((input, ctx) => {
					// The address fields are only used (and required) for a new address.
					if (input.addressId !== 'new') return;
					for (const issue of deliveryAddress.safeParse(input).error?.issues ?? []) {
						ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path });
					}
				}),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to check out.');
				const stripe = getStripe();
				if (!stripe) {
					throw new ActionError({ code: 'SERVICE_UNAVAILABLE', message: 'Payments aren’t set up on this site yet.' });
				}
				const db = getDb();
				let address: DeliveryAddress;
				if (input.addressId === 'new') {
					address = deliveryAddress.parse(input);
				} else {
					const saved = await getAddress(db, user.id, input.addressId);
					if (!saved) {
						throw new ActionError({
							code: 'NOT_FOUND',
							message: 'That address no longer exists. Please choose another.',
						});
					}
					const { id: _id, isDefault: _isDefault, ...rest } = saved;
					address = rest;
				}

				// Release stock held by earlier unpaid attempts first, so it's available to this order.
				await settlePendingOrders(stripe, db, user.id);
				if (input.addressId !== 'new') {
					await touchAddress(db, user.id, input.addressId);
				} else if (input.saveAddress) {
					// A full address book shouldn't stop the order; the address just isn't remembered.
					await createAddress(db, user.id, address).catch((error) => {
						if (!(error instanceof AddressError)) throw error;
					});
				}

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

	wishlist: {
		/** Product ids on the signed-in user's wishlist. Guests have none. */
		get: defineAction({
			handler: async (_input, { locals }) => (locals.user ? getWishlist(getDb(), locals.user.id) : []),
		}),

		add: defineAction({
			input: z.object({ productId }),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to save products to your wishlist.');
				try {
					return await addToWishlist(getDb(), user.id, input.productId);
				} catch (error) {
					if (error instanceof WishlistError) throw new ActionError({ code: 'NOT_FOUND', message: error.message });
					throw error;
				}
			},
		}),

		remove: defineAction({
			input: z.object({ productId }),
			handler: (input, context) =>
				removeFromWishlist(getDb(), requireUser(context, 'Please sign in to use your wishlist.').id, input.productId),
		}),
	},

	reviews: {
		/** Creates or replaces the signed-in customer's review. Submitted as a plain HTML form from the product page. */
		save: defineAction({
			accept: 'form',
			input: z.object({
				productId,
				rating: z.number({ error: 'Choose a star rating.' }).int().min(1, 'Choose a star rating.').max(5),
				title: optionalText(MAX_REVIEW_TITLE, `Keep the title to ${MAX_REVIEW_TITLE} characters or fewer.`),
				body: optionalText(MAX_REVIEW_BODY, `Keep your review to ${MAX_REVIEW_BODY} characters or fewer.`),
			}),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to review products.');
				try {
					await saveReview(getDb(), { ...input, userId: user.id, authorName: reviewAuthorName(user.name) });
				} catch (error) {
					if (error instanceof ReviewError) {
						throw new ActionError({
							code: error.reason === 'not-bought' ? 'FORBIDDEN' : 'NOT_FOUND',
							message: error.message,
						});
					}
					throw error;
				}
			},
		}),

		delete: defineAction({
			accept: 'form',
			input: z.object({ productId }),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to manage your reviews.');
				await deleteReview(getDb(), user.id, input.productId);
			},
		}),

		/** Marks another customer's review as helpful, or takes the vote back. Posted as a plain HTML form. */
		vote: defineAction({
			accept: 'form',
			input: z.object({
				productId,
				reviewId: z.number().int().positive(),
				// Sent explicitly (not toggled) so a repeated submission doesn't flip the vote back.
				helpful: z.enum(['true', 'false']),
			}),
			handler: async (input, context) => {
				const user = requireUser(context, 'Please sign in to vote on reviews.');
				try {
					await setHelpfulVote(getDb(), { ...input, userId: user.id, helpful: input.helpful === 'true' });
				} catch (error) {
					if (error instanceof ReviewError) {
						throw new ActionError({
							code: error.reason === 'own-review' ? 'FORBIDDEN' : 'NOT_FOUND',
							message: error.message,
						});
					}
					throw error;
				}
			},
		}),
	},

	addresses: {
		create: defineAction({
			accept: 'form',
			input: z.object({ ...addressFields, makeDefault: z.boolean() }),
			handler: ({ makeDefault, ...address }, context) =>
				withAddresses(context, async (userId) => {
					await createAddress(getDb(), userId, address, { makeDefault });
				}),
		}),

		update: defineAction({
			accept: 'form',
			input: z.object({ id: addressId, ...addressFields, makeDefault: z.boolean() }),
			handler: ({ id, makeDefault, ...address }, context) =>
				withAddresses(context, (userId) => updateAddress(getDb(), userId, id, address, { makeDefault })),
		}),

		setDefault: defineAction({
			accept: 'form',
			input: z.object({ id: addressId }),
			handler: ({ id }, context) => withAddresses(context, (userId) => setDefaultAddress(getDb(), userId, id)),
		}),

		delete: defineAction({
			accept: 'form',
			input: z.object({ id: addressId }),
			handler: ({ id }, context) => withAddresses(context, (userId) => deleteAddress(getDb(), userId, id)),
		}),
	},
};
