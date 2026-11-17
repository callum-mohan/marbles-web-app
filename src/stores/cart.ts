import { actions } from 'astro:actions';
import { atom, computed, onMount } from 'nanostores';
import { loginUrl } from '../lib/auth/redirect';
import { type CartItem, cartItemKey, MAX_QUANTITY, OPTION_KEYS, type Selection, selectionKey } from '../lib/product';

/**
 * The cart lives in Neon and belongs to the signed-in user (guests have none). This store mirrors it in the browser:
 * changes are applied optimistically, sent to the server in order, and then replaced by the
 * server's copy once no other changes are pending.
 */
export const $cart = atom<CartItem[]>([]);
/** False until the server cart has been fetched for the first time. */
export const $cartLoaded = atom(false);
/** Message from the last failed change (e.g. not enough stock), cleared by the next change. */
export const $cartError = atom<string | null>(null);

export const $cartCount = computed($cart, (items) => items.reduce((total, item) => total + item.quantity, 0));

type ServerResult = { data?: CartItem[]; error?: { code?: string; message: string } };

let queue: Promise<unknown> = Promise.resolve();
let pending = 0;

function enqueue(request: () => Promise<ServerResult>): Promise<boolean> {
	pending++;
	const run = queue.then(async () => {
		let result: ServerResult;
		try {
			result = await request();
		} catch {
			result = { error: { message: 'Could not reach the shop. Please try again.' } };
		}
		pending--;

		if (result.error?.code === 'UNAUTHORIZED') {
			// The session has ended; sign in again and come back here.
			window.location.assign(loginUrl(window.location.pathname + window.location.search));
			return false;
		}
		if (result.error) {
			$cartError.set(result.error.message);
			if (pending === 0) {
				// Roll back the optimistic change by re-reading the server's cart.
				const fresh = await actions.cart.get().catch(() => undefined);
				if (fresh?.data && pending === 0) $cart.set(fresh.data);
			}
			return false;
		}
		if (pending === 0 && result.data) $cart.set(result.data);
		return true;
	});
	queue = run;
	return run;
}

// Older versions of the site kept the cart in localStorage. Import it once, then forget it.
const LEGACY_STORAGE_KEY = 'marbles:cart';

function isLegacyCartItem(value: unknown): value is CartItem {
	if (typeof value !== 'object' || value === null) return false;
	const item = value as Record<string, unknown>;
	const selection = item.selection as Record<string, unknown> | null;
	return (
		typeof item.productId === 'string' &&
		Number.isInteger(item.quantity) &&
		(item.quantity as number) > 0 &&
		typeof selection === 'object' &&
		selection !== null &&
		Object.entries(selection).every(
			([key, v]) => (OPTION_KEYS as readonly string[]).includes(key) && typeof v === 'string',
		)
	);
}

function readLegacyCart(): CartItem[] {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) ?? '[]');
		return Array.isArray(parsed)
			? parsed
					.filter(isLegacyCartItem)
					.slice(0, 100)
					.map((item) => ({ ...item, quantity: Math.min(MAX_QUANTITY, item.quantity) }))
			: [];
	} catch {
		return [];
	}
}

let loadStarted = false;

onMount($cart, () => {
	if (loadStarted || typeof window === 'undefined') return;
	loadStarted = true;

	const legacy = readLegacyCart();
	void enqueue(async () => {
		if (legacy.length === 0) return actions.cart.get();
		const result = await actions.cart.import({ items: legacy });
		// Guests can't have a cart, so keep the legacy one until they sign in.
		if (result.error?.code === 'UNAUTHORIZED') return actions.cart.get();
		if (!result.error) localStorage.removeItem(LEGACY_STORAGE_KEY);
		return result;
	}).finally(() => $cartLoaded.set(true));
});

const clamp = (quantity: number) => Math.min(MAX_QUANTITY, Math.max(1, Math.floor(quantity)));

const findItem = (key: string) => $cart.get().find((item) => cartItemKey(item) === key);

/** Resolves to false if the server rejected the change (see $cartError). */
export function addToCart(productId: string, selection: Selection, quantity = 1): Promise<boolean> {
	const key = selectionKey(productId, selection);
	const items = $cart.get();
	const existing = items.find((item) => cartItemKey(item) === key);

	$cartError.set(null);
	$cart.set(
		existing
			? items.map((item) => (item === existing ? { ...item, quantity: clamp(item.quantity + quantity) } : item))
			: [...items, { productId, selection: { ...selection }, quantity: clamp(quantity) }],
	);
	return enqueue(() => actions.cart.add({ productId, selection, quantity: clamp(quantity) }));
}

export function setQuantity(key: string, quantity: number): Promise<boolean> {
	if (quantity < 1) return removeFromCart(key);
	const item = findItem(key);
	if (!item) return Promise.resolve(false);

	$cartError.set(null);
	$cart.set($cart.get().map((i) => (i === item ? { ...i, quantity: clamp(quantity) } : i)));
	return enqueue(() =>
		actions.cart.setQuantity({ productId: item.productId, selection: item.selection, quantity: clamp(quantity) }),
	);
}

export function removeFromCart(key: string): Promise<boolean> {
	const item = findItem(key);
	if (!item) return Promise.resolve(false);

	$cartError.set(null);
	$cart.set($cart.get().filter((i) => i !== item));
	return enqueue(() => actions.cart.setQuantity({ productId: item.productId, selection: item.selection, quantity: 0 }));
}

export function clearCart(): Promise<boolean> {
	$cartError.set(null);
	$cart.set([]);
	return enqueue(() => actions.cart.clear());
}
