## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Formatting and linting

[Biome](https://biomejs.dev) formats and lints the project (config in `biome.json`), and CI fails if `biome ci` reports a problem. Run `npm run lint:fix` before committing. Explain any `biome-ignore` comment with a reason.

Husky hooks (`.husky/`) run Biome on staged files before each commit and the full CI checks (`biome ci`, `astro check`, `astro build`) before each push. Fix the reported problems rather than bypassing the hooks with `--no-verify`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## Database

Neon Postgres via Drizzle ORM; see the "Architecture" and "Database" sections of README.md.

- Change the schema in `src/lib/db/schema.ts`, then `npm run db:generate` and `npm run db:migrate`. Never hand-edit applied migrations in `db/migrations/`.
- Local commands use the Neon `dev` branch (`.env` for drizzle-kit/seed, `.dev.vars` for the Cloudflare runtime). Don't run migrations or seeds against `main` unless asked.
- Runtime code must stay compatible with Cloudflare Workers: query through `getDb()` (`drizzle-orm/neon-http`), not `pg`.

## Auth

Managed Better Auth (Neon Auth) via `@neon/auth/server`; see the "Architecture" section of README.md.

- Call auth only from the server through `Astro.locals.auth` / `Astro.locals.user` (set in `src/middleware.ts`). Don't add a browser auth client.
- Pages render on demand (`export const prerender = false`) so the header shows the signed-in user in the first response. Don't prerender pages that use `Layout.astro`; `Astro.locals.user` is always null there.
- Add pages that need a signed-in user to `PROTECTED_PATHS` in `src/middleware.ts`. Validate any redirect target with `safeRedirect()`.

## Checkout and orders

Stripe Checkout (test mode) via `src/lib/stripe.ts`; see "Orders" and "Payments with Stripe" in README.md.

- Compute prices on the server from the catalogue, never from the browser.
- Change order status only through `src/lib/db/orders.ts`. Each change only applies to a `pending` order and is safe to repeat, because Stripe webhooks and the confirmation page can both settle the same order.
- Placing an order reserves stock and cancelling releases it. The `product_variants_stock_nonnegative` check constraint is what prevents overselling, so keep stock changes inside the same SQL statement as the order change.
