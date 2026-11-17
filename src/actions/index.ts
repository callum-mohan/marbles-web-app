import { type ActionAPIContext, ActionError, defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { authErrorMessage } from '../lib/auth/server';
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
import { type CartItem, MAX_QUANTITY } from '../lib/product';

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

function requireUser(context: ActionAPIContext) {
	const { user } = context.locals;
	if (!user) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Please sign in to use your cart.' });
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
};
