import { defineMiddleware } from 'astro:middleware';
import { loginUrl } from './lib/auth/redirect';
import { createAuth, getUser } from './lib/auth/server';
import { clearCartId, readCartId } from './lib/cart-cookie';
import { mergeAnonymousCart } from './lib/db/cart';
import { type Catalog, loadCatalog } from './lib/db/catalog';
import { getDb } from './lib/db/client';

/** Pages that need a signed-in user. Guests are sent to /login and brought back afterwards. */
const PROTECTED_PATHS = ['/account', '/cart', '/checkout', '/orders', '/wishlist'];

const isProtected = (pathname: string) =>
	PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

export const onRequest = defineMiddleware(async (context, next) => {
	// Pages and the shared footer both need the catalogue; load it at most once per request.
	let catalog: Promise<Catalog> | undefined;
	context.locals.catalog = () => (catalog ??= loadCatalog());

	// Prerendered pages are built without a visitor. All pages currently render on demand so the header knows the user.
	if (context.isPrerendered) {
		context.locals.user = null;
		return next();
	}

	context.locals.auth = createAuth(context);
	const user = await getUser(context.locals.auth, context);
	context.locals.user = user;

	const anonymousCartId = user && readCartId(context.cookies);
	if (user && anonymousCartId) {
		try {
			await mergeAnonymousCart(getDb(), anonymousCartId, user.id);
			clearCartId(context.cookies);
		} catch (error) {
			// Keep the cookie so the merge is retried on the next request.
			console.error('Failed to merge anonymous cart', error);
		}
	}

	if (!user && isProtected(context.url.pathname)) {
		return context.redirect(loginUrl(context.url.pathname + context.url.search));
	}
	return next();
});
