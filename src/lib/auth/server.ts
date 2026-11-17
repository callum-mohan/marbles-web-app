import { NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET } from 'astro:env/server';
import {
	createAuthServer,
	extractNeonAuthCookies,
	NEON_AUTH_NETWORK_ERROR_CODES,
	NEON_AUTH_SESSION_COOKIE_NAME,
	NEON_AUTH_SESSION_DATA_COOKIE_NAME,
	type NeonAuthServer,
} from '@neon/auth/server';
import type { APIContext } from 'astro';

export type Auth = NeonAuthServer;

export interface User {
	id: string;
	name: string;
	email: string;
	createdAt: Date;
}

/**
 * Managed Better Auth, called from the server for the current request. Sign-in, sign-up and sign-out go
 * through Astro Actions / endpoints, so the browser only ever sees first-party, httpOnly cookies.
 */
export function createAuth({ request, cookies, url }: Pick<APIContext, 'request' | 'cookies' | 'url'>): Auth {
	return createAuthServer({
		baseUrl: NEON_AUTH_BASE_URL,
		cookieSecret: NEON_AUTH_COOKIE_SECRET,
		context: () => ({
			getCookies: () => extractNeonAuthCookies(request.headers),
			setCookie: (name, value, { maxAge, expires, path, domain, secure, httpOnly, sameSite }) =>
				cookies.set(name, value, { maxAge, expires, path, domain, secure, httpOnly, sameSite }),
			getHeader: (name) => request.headers.get(name),
			// Server-to-server calls carry the site's own origin, which Neon Auth checks against its trusted domains.
			getOrigin: () => url.origin,
			getFramework: () => 'astro',
		}),
	});
}

/**
 * The signed-in user, or null. Usually answered from the signed session-data cookie without a network call;
 * Neon Auth is only asked when that cache expires (every 5 minutes).
 */
export async function getUser(auth: Auth, { cookies }: Pick<APIContext, 'cookies'>): Promise<User | null> {
	if (!cookies.has(NEON_AUTH_SESSION_COOKIE_NAME)) return null;
	const { data, error } = await auth.getSession();
	if (error) {
		console.error('Neon Auth getSession failed', error);
		return null;
	}
	const user = data?.user;
	if (!user) return null;
	return { id: user.id, name: user.name, email: user.email, createdAt: new Date(user.createdAt) };
}

/** Removes the auth cookies even if Neon Auth couldn't be reached to end the session. */
export function clearAuthCookies({ cookies }: Pick<APIContext, 'cookies'>): void {
	for (const name of [NEON_AUTH_SESSION_COOKIE_NAME, NEON_AUTH_SESSION_DATA_COOKIE_NAME]) {
		cookies.delete(name, { path: '/', secure: true, httpOnly: true, sameSite: 'lax' });
	}
}

/** A message that is safe to show on the sign-in and register forms. */
export function authErrorMessage(error: { status: number; code?: string; message?: string }): string {
	if ((NEON_AUTH_NETWORK_ERROR_CODES as readonly (string | undefined)[]).includes(error.code) || error.status >= 500) {
		return 'We couldn’t reach the sign-in service. Please try again.';
	}
	if (error.status === 429) return 'Too many attempts. Please wait a moment and try again.';
	return error.message || 'Something went wrong. Please try again.';
}
