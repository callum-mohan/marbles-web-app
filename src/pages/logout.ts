import type { APIRoute } from 'astro';
import { clearAuthCookies } from '../lib/auth/server';

export const prerender = false;

/** Sign-out is a POST so it can't be triggered by a link or image; Astro's checkOrigin guards it against CSRF. */
export const POST: APIRoute = async (context) => {
	if (context.locals.user) {
		const { error } = await context.locals.auth.signOut();
		if (error) console.error('Neon Auth signOut failed', error);
	}
	clearAuthCookies(context);
	return context.redirect('/', 303);
};
