import { actions } from 'astro:actions';
import { atom, onMount } from 'nanostores';
import { loginUrl } from '../lib/auth/redirect';

/** The signed-in customer's wishlist (product ids) as last confirmed by the server. Null until first fetched. */
export const $wishlist = atom<ReadonlySet<string> | null>(null);
/**
 * Changes the server hasn't confirmed yet, applied on top of $wishlist (or, before it has loaded, on top of the
 * state each page was rendered with), so the hearts update straight away.
 */
export const $wishlistChanges = atom<Readonly<Record<string, boolean>>>({});
/** Message from the last failed change, cleared by the next change. */
export const $wishlistError = atom<string | null>(null);

/** Whether to show the product as saved. `rendered` is its state when the page was rendered. */
export function isWishlisted(
	productId: string,
	wishlist: ReadonlySet<string> | null,
	changes: Readonly<Record<string, boolean>>,
	rendered: boolean,
): boolean {
	return changes[productId] ?? (wishlist ? wishlist.has(productId) : rendered);
}

type ServerResult = { data?: string[]; error?: { code?: string; message: string } };

let queue: Promise<unknown> = Promise.resolve();
let pending = 0;

/** Adopts the server's list once nothing else is in flight, dropping the optimistic changes it now includes. */
function settle(ids: string[] | undefined) {
	if (pending > 0) return;
	if (ids) $wishlist.set(new Set(ids));
	$wishlistChanges.set({});
}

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
			window.location.assign(loginUrl(window.location.pathname + window.location.search));
			return false;
		}
		if (result.error) {
			$wishlistError.set(result.error.message);
			if (pending === 0) {
				// Roll back to the server's list (or the last one we had, if that can't be fetched either).
				const fresh = await actions.wishlist.get().catch(() => undefined);
				settle(fresh?.data);
			}
			return false;
		}
		settle(result.data);
		return true;
	});
	queue = run;
	return run;
}

let loadStarted = false;

onMount($wishlist, () => {
	if (loadStarted || typeof window === 'undefined') return;
	loadStarted = true;
	void enqueue(() => actions.wishlist.get());
});

/** Adds or removes the product. Resolves to false if the server rejected the change (see $wishlistError). */
export function setWishlisted(productId: string, saved: boolean): Promise<boolean> {
	$wishlistError.set(null);
	$wishlistChanges.set({ ...$wishlistChanges.get(), [productId]: saved });
	return enqueue(() => (saved ? actions.wishlist.add({ productId }) : actions.wishlist.remove({ productId })));
}
