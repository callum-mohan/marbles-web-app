import type { AstroCookies } from 'astro';

/** Carts now belong to signed-in users; this cookie only identifies a legacy anonymous cart to merge on sign-in. */
const COOKIE_NAME = 'cart_id';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The anonymous cart id, or null if the cookie is missing or malformed. */
export function readCartId(cookies: AstroCookies): string | null {
	const value = cookies.get(COOKIE_NAME)?.value;
	return value && UUID.test(value) ? value : null;
}

export function clearCartId(cookies: AstroCookies): void {
	cookies.delete(COOKIE_NAME, { path: '/' });
}
