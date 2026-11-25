## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Formatting and linting

[Biome](https://biomejs.dev) formats and lints the project (config in `biome.json`), and CI fails if `biome ci` reports a problem. Run `npm run lint:fix` before committing. Explain any `biome-ignore` comment with a reason.

Husky hooks (`.husky/`) run Biome on staged files before each commit and the full CI checks (`biome ci`, `astro check`, `npm test`, `astro build`) before each push. Fix the reported problems rather than bypassing the hooks with `--no-verify`.

## Testing

- `npm test` runs the Vitest unit tests (`src/**/*.test.ts`) in CI and before each push. Keep them to plain TypeScript in `src/lib`, with no database or network.
- `npm run test:e2e` runs the Playwright tests in `e2e/` locally against the dev server and the Neon branch in `.env` / `.dev.vars`. They sign in as the demo customers from `npm run db:seed:demo` (`db/seed/demo-customers.ts`, password `DEMO_PASSWORD` in `.env`).
- Add a unit test for new pure logic and an e2e test for each new user flow, covering its acceptance criteria.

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

## Workflow

Work goes ticket → branch → PR, using the skills in `.github/skills/`:

1. `jira-ticket`: turn an idea into a Jira ticket (shown for approval before it's created).
2. `start-ticket`: move the ticket to In Progress, create the git branch and a Neon preview branch, and agree a plan.
3. `review-branch`: review the branch's changes against the rules in this file.
4. `ship-ticket`: run the checks and the review, commit, push, open the PR with Copilot review, and move the ticket to In Review.
5. `release-notes`: after merge, check the deploy, add release notes to Confluence, close the ticket and clean up.

`demo-reset` undoes a rehearsal run.

Conventions:

- Branches: `feat/MARB-<n>-<short-slug>` (or `fix/…`, `chore/…`). Neon preview branches: `preview/MARB-<n>`, created from `dev`.
- Commits and PR titles: `feat(MARB-<n>): <summary in the imperative>`. Including the key links them to the ticket.
- Never print or open `.env` / `.dev.vars` (they hold credentials). Switch Neon branches with `npm run neon:use -- <endpoint id>`. To check which branch is in use, run `grep -o 'ep-[a-z0-9-]*' .env`.
- Migrations must stay compatible with the Worker that's already deployed: deploys migrate Neon `main` before the new Worker goes live. Add tables and columns; don't rename or drop in the same release.

IDs used by the skills:

| What                            | Value                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Jira site / project / board     | `marbles-demo.atlassian.net` / `MARB` (team-managed) / board `2`: To Do → In Progress → In Review → Done |
| Confluence release notes        | Space `MARB` ("Lost Your Marbles"), page "Release notes", id `262338`                                    |
| GitHub repo                     | `callum-mohan/marbles-web-app`                                                                           |
| Neon project                    | `quiet-waterfall-18861747`                                                                               |
| Neon `dev` branch               | `br-super-mouse-zay0olrl` (read-write endpoint `ep-fancy-paper-zaghc4ko`)                                |
| Neon `main` branch (production) | `br-shiny-credit-za8np9zx`. Never write to it.                                                           |
| Production URL                  | https://www.lostyourmarbles.co.uk                                                                        |
