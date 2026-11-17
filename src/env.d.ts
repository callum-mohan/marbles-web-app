declare namespace App {
	interface Locals {
		/** Request-scoped, lazily loaded catalogue from Neon. */
		catalog: () => Promise<import('./lib/db/catalog').Catalog>;
		/** Managed Better Auth for this request. Not available on prerendered pages. */
		auth: import('./lib/auth/server').Auth;
		/** The signed-in user, or null. Always null on prerendered pages. */
		user: import('./lib/auth/server').User | null;
	}
}
