# Lost Your Marbles

A demo marble shop built with [Astro](https://astro.build), Tailwind CSS and React islands, backed by a [Neon](https://neon.tech) Postgres database and deployed to [Cloudflare Workers](https://developers.cloudflare.com/workers/). All product data is mock data and nothing is ever charged.

## Getting started

Requires Node.js 22.23.4 or later (see `.nvmrc`) and access to the Neon project `marbles-web-app` (`aws-eu-west-2`).

```sh
nvm use
npm install
cp .env.example .env            # used by drizzle-kit and the seed script
cp .dev.vars.example .dev.vars  # used by the local Cloudflare runtime (dev, build, preview)
# Paste the Neon "dev" branch connection string into both files (Neon console → Connect → pooled).
# In .dev.vars, also set NEON_AUTH_BASE_URL (Neon console → dev branch → Auth) and a NEON_AUTH_COOKIE_SECRET
# of at least 32 characters (openssl rand -base64 32).
# To take (test) payments, also set STRIPE_SECRET_KEY (see "Payments with Stripe").
npm run dev                     # http://localhost:4321
```

| Command                       | Action                                                              |
| :---------------------------- | :------------------------------------------------------------------ |
| `npm run dev`                 | Start the dev server (runs in Cloudflare's `workerd` runtime)       |
| `npm run build`               | Build the Worker to `./dist/`                                       |
| `npm run preview`             | Preview the production build locally in `workerd`                   |
| `npm run check`               | Type-check the project                                              |
| `npm run lint`                | Check formatting, import order and lint rules with Biome            |
| `npm run lint:fix`            | Apply Biome's formatting and safe lint fixes                        |
| `npm run format`              | Format files with Biome                                             |
| `npm test`                    | Run the Vitest unit tests                                           |
| `npm run test:e2e`            | Run the Playwright end-to-end tests (see "Testing")                 |
| `npm run db:generate`         | Generate a SQL migration from changes to `src/lib/db/schema.ts`     |
| `npm run db:migrate`          | Apply pending migrations to the database in `DATABASE_URL`          |
| `npm run db:seed`             | Sync categories, products, options and variants from `db/seed/`     |
| `npm run db:seed:demo`        | Create the demo customers, their orders and reviews (not on `main`) |
| `npm run db:studio`           | Browse the database with Drizzle Studio                             |
| `npm run neon:use -- <ep-id>` | Point `.env` and `.dev.vars` at another Neon branch's endpoint      |

### Git hooks

`npm install` sets up [Husky](https://typicode.github.io/husky/) Git hooks:

- **pre-commit** runs `biome check --write` on staged files through [lint-staged](https://github.com/lint-staged/lint-staged). It stages any formatting and safe fixes, and blocks the commit if errors remain.
- **pre-push** runs the CI checks: `biome ci`, `npm run check`, `npm test` and `npm run build`.

Git runs the hooks with the Node.js on your `PATH`, so run `nvm use` first (Astro refuses older versions). To skip the hooks in an emergency, pass `--no-verify`; CI still runs the same checks.

### Testing

- **Unit tests** ([Vitest](https://vitest.dev)): `src/**/*.test.ts`, for plain TypeScript in `src/lib` with no database or network. `npm test` runs them, and so do CI and the pre-push hook.
- **End-to-end tests** ([Playwright](https://playwright.dev)): `e2e/`, run locally with `npm run test:e2e`. Playwright starts the dev server (or reuses one that's already running) against the Neon branch in `.env` / `.dev.vars`. The tests sign in as the demo customers, so set up the branch once:
  1. Set `DEMO_PASSWORD` in `.env` (see `.env.example`).
  2. Run `npm run db:seed:demo`. This creates Ada Lovelace (`ada.demo@example.com`, the customer to sign in as in a demo), Grace Hopper and Alan Turing, each with a fulfilled order and reviews, mostly on the Classic Cat's Eye. It refuses to run against `main` and is safe to re-run.
  3. Run `npx playwright install chromium` once per machine.

  The e2e tests don't run in CI, because they need a Neon branch.

### Development workflow

Features go Jira ticket → branch → PR, with Copilot skills in `.github/skills/` doing the routine steps, and you making the decisions: the ticket draft, the plan and its assumptions, which review findings to accept, and the merge:

| Skill           | What it does                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jira-ticket`   | Turns an idea into a ticket in the `MARB` Jira project, after you approve the draft.                                                                                 |
| `start-ticket`  | Moves the ticket to In Progress, creates `feat/MARB-<n>-…` and a Neon `preview/MARB-<n>` branch from `dev` (switched to with `npm run neon:use`), and agrees a plan. |
| `review-branch` | Reviews the branch against the rules in `AGENTS.md`, with a report in `code_reviews/`.                                                                               |
| `ship-ticket`   | Runs the checks and the review, commits, pushes, opens the PR (from `.github/pull_request_template.md`) with a Copilot review, and moves the ticket to In Review.    |
| `release-notes` | After merge, checks the deploy, adds a Confluence release-notes entry, closes the ticket and removes the preview branch.                                             |
| `demo-reset`    | Undoes a rehearsal run that wasn't merged.                                                                                                                           |

Each Neon preview branch is a copy of `dev`, with the same credentials and Neon Auth users, so `npm run neon:use -- <endpoint id>` only swaps the endpoint in the hosts. Copilot code review follows `.github/copilot-instructions.md`. The IDs the skills use are in the "Workflow" section of `AGENTS.md`.

## Features

- **Home** (`/`): hero, category tiles and featured products. Rendered on demand.
- **Shop** (`/products`): search, category filter and sort. State lives in the URL (`?q=&category=&sort=`) so results are shareable. Product cards show the average star rating and a heart to save the product to the wishlist. Rendered on demand.
- **Product detail** (`/products/[slug]`): variant picker (size, colour, pack size, finish), live price, stock level, quantity, add to cart and save to wishlist, followed by customer reviews. Rendered on demand.
- **Reviews** (on the product page): average rating, a breakdown by stars and 50 reviews, newest first or, with "Most helpful" (`?reviewSort=helpful`), by helpful votes. Only customers with a paid order for the product can review it: a 1–5 star rating, with an optional title and comment. Reviews are published straight away, and the author can edit or delete theirs. Reviewers are shown by first name and last initial. Any signed-in customer can mark other customers' reviews as helpful, and press the button again to take the vote back; everyone sees "N people found this helpful".
- **Wishlist** (`/wishlist`): products the customer has saved with the heart on a product card or page. Requires sign-in; guests who tap a heart are asked to sign in and brought back.
- **Cart** (`/cart`): change quantities, remove items, subtotal. Stored in the database against the customer's account, so it follows them across devices. Shows the delivery charge (£3.95, free from £40) and total. Requires sign-in.
- **Checkout** (`/checkout`): pick a saved delivery address (the default is preselected) or enter a new UK address (optionally saved to the address book), order summary, then payment on a [Stripe Checkout](https://docs.stripe.com/payments/checkout) page in test mode. Requires sign-in.
- **Order confirmation** (`/orders/[id]`): items, totals, delivery address and payment status, with a breadcrumb back to the order history. Only visible to the customer who placed the order.
- **Order history** (`/account/orders`): every order the customer has placed, newest first, with its date, status, item count and total, each linking to its order page. Requires sign-in.
- **Address book** (`/account/addresses`): add, edit and delete up to 10 delivery addresses, and choose the default. Requires sign-in.
- **Accounts**: register (`/register`), sign in (`/login`) and an account page (`/account`) showing the customer's details, counts of their orders, saved addresses and wishlist, their five most recent orders, and sign-out. Email and password only, with no email verification. Guests can browse, but "Add to cart" asks them to sign in first and brings them back afterwards (`?redirectTo=`). The account pages, order pages and wishlist share tabs (Overview, Orders, Addresses, Wishlist) for moving between them.

Only the interactive parts (cart count, product browser, purchase panel, cart, wishlist hearts and wishlist page) are hydrated as React islands, sharing cart and wishlist state via [nanostores](https://github.com/nanostores/nanostores). Reviews and the address book are plain HTML forms that post to Astro Actions through their own page, so they work without JavaScript.

## Architecture

- **Database:** Neon Postgres. The schema is defined with [Drizzle ORM](https://orm.drizzle.team) in `src/lib/db/schema.ts`. At runtime the Worker queries Neon over HTTP with `@neondatabase/serverless` (`drizzle-orm/neon-http`). There's no connection pool to manage.
- **Catalogue:** `src/middleware.ts` gives every request a lazy `Astro.locals.catalog()`. It loads categories, products, options and stock in a single batched round trip, at most once per request.
- **Auth:** [Managed Better Auth](https://neon.com/docs/auth/about) (Neon Auth), which stores users and sessions in the branch's `neon_auth` schema. All auth calls are made from the server with `@neon/auth/server` (`src/lib/auth/server.ts`), via Astro Actions (`auth.signIn`, `auth.signUp`) and `POST /logout`, so the browser only ever holds first-party `httpOnly` cookies and no auth SDK is shipped to it. `src/middleware.ts` puts the signed-in user in `Astro.locals.user` (usually from a signed session cookie, without a network call) and redirects guests away from the pages in `PROTECTED_PATHS` (`/account`, `/cart`, `/checkout`, `/orders`, `/wishlist`). Every page renders on demand, so the header's account link (`UserMenu.astro`) is part of the first response and never pops in.
- **Cart:** one per user (`carts.user_id`, which references `neon_auth.user` and is deleted with the user). Cart changes go through [Astro Actions](https://docs.astro.build/en/guides/actions/) (`src/actions/index.ts`), which validate options and stock on the server. The browser store (`src/stores/cart.ts`) applies each change immediately, sends the changes to the server in order, and then adopts the server's copy, rolling back if a change is rejected. Older versions of the site kept anonymous carts in a `cart_id` cookie or in `localStorage`; these are merged into the customer's cart the first time they're signed in.
- **Wishlist:** `wishlist_items` holds one row per user and product (whole products, not variants). The browser store (`src/stores/wishlist.ts`) works like the cart's: hearts update immediately, changes go to the `wishlist.*` actions in order, and the server's list replaces the local copy. Pages pass in whether each product was saved when they were rendered, so hearts don't flicker while the list loads.
- **Reviews:** `product_reviews` allows one review per user and product. `reviews.save` (`saveReview` in `src/lib/db/reviews.ts`) checks for a `paid` or `fulfilled` order containing the product in the same SQL statement as the insert or update, so the purchase check can't be bypassed. The catalogue loader adds each product's average rating and review count (`Product.rating`). Helpful votes live in `review_votes`, keyed by review and user so a customer has at most one vote per review; they're deleted with the review or the user. The helpful form sends the state it wants (`helpful=true` or `false`) to `reviews.vote` (`setReviewVote`), so a repeated submit can't flip the vote, and the insert itself excludes the customer's own review. `getProductReviews` counts the votes in one grouped query in the same batch, and applies the 50-review limit after sorting.
- **Address book:** `addresses` holds each customer's saved addresses. A partial unique index allows only one default per customer, so `src/lib/db/addresses.ts` changes the default in one transaction that clears the old default first. Deleting the default makes the most recently used remaining address the default. Checkout sends either a saved `addressId` or `addressId=new` with the address fields. Migration `0003` copied each row of the old single-address `saved_addresses` table into `addresses` as that customer's default. `saved_addresses` is now unused, but it stays in the schema so the previously deployed Worker keeps working until the new one is live. Drop it in a later migration.
- **Stock:** tracked per variant (size × colour × finish) in single marbles. A pack size multiplies the units used, so "Pack of 10" needs 10 in stock. The UI shows "Out of stock" or "Only N left" and caps quantities; the server enforces the same limits. Adding to a cart doesn't reserve stock; starting checkout does (see "Orders").
- **Orders:** submitting `/checkout` runs the `checkout.start` action, which turns the cart into a `pending` order in a single SQL statement (`placeOrder` in `src/lib/db/orders.ts`). Prices come from the catalogue and product details are copied onto `order_items`, so orders stay accurate if the catalogue changes. The same statement reserves the stock; if any variant would go below zero, its check constraint aborts the whole statement, so concurrent checkouts can't oversell. The action then creates a Stripe Checkout Session (`src/lib/stripe.ts`) and redirects to it. The cart is left alone until payment.
  - **Paid:** Stripe's `checkout.session.completed` webhook (`/api/stripe/webhook`) marks the order `paid` and removes the ordered lines from the cart. The confirmation page also asks Stripe if the order is still pending, so it doesn't matter which arrives first.
  - **Not paid:** sessions expire after 30 minutes; the `checkout.session.expired` webhook cancels the order and returns its stock. If the customer comes back to `/checkout` instead of paying, their unpaid session is expired straight away so the stock is released at once.
  - Every status change only applies to a `pending` order, so repeated webhooks and page loads are harmless. Order history isn't built yet.

## Payments with Stripe

Payments use Stripe in **test mode**, so no money moves: pay with card `4242 4242 4242 4242`, any future expiry date and any CVC. Without `STRIPE_SECRET_KEY` the shop still runs, but checkout says payments aren't set up.

1. In the [Stripe dashboard](https://dashboard.stripe.com/test/apikeys) (test mode), copy the secret key (`sk_test_…`) into `.dev.vars` as `STRIPE_SECRET_KEY`.
2. Optionally, forward webhooks locally with the [Stripe CLI](https://docs.stripe.com/stripe-cli): `stripe listen --events checkout.session.completed,checkout.session.expired --forward-to localhost:4321/api/stripe/webhook`, and put the `whsec_…` secret it prints in `.dev.vars` as `STRIPE_WEBHOOK_SECRET`. Without it, payments are still confirmed when the customer returns to the confirmation page, but stock held by an abandoned checkout is only released when that customer next opens `/checkout`.
3. For production, add a webhook endpoint in the dashboard for `https://www.lostyourmarbles.co.uk/api/stripe/webhook` with the `checkout.session.completed` and `checkout.session.expired` events, and set both secrets on the Worker (see "Worker runtime secrets").

## Database

### Branches

| Neon branch | Used by                                    |
| :---------- | :----------------------------------------- |
| `main`      | Production (the deployed Worker)           |
| `dev`       | Local development (`.env` and `.dev.vars`) |

To reset `dev` to production data, use **Reset from parent** in the Neon console. For a throwaway branch per feature, create a branch from `main` and point your local files at it.

### Changing the schema

1. Edit `src/lib/db/schema.ts`.
2. `npm run db:generate -- --name describe_the_change` writes a new SQL file to `db/migrations/`. Review it and commit it.
3. `npm run db:migrate` applies it to `dev`.
4. Before deploying, apply it to production. CI does this automatically if `MIGRATION_DATABASE_URL` is set (see "Deploying to Cloudflare Workers"). Otherwise run:

   ```sh
   DATABASE_URL="<main branch connection string>" npm run db:migrate
   ```

Migrations are plain SQL and run in a transaction. Never edit a migration that has already been applied; add a new one instead.

`neon_auth` is created and owned by Neon Auth. `src/lib/db/schema.ts` declares `neon_auth.user` only so app tables can reference it. drizzle-kit still writes a `CREATE TABLE "neon_auth"."user"` statement if that declaration changes, so remove it from the generated migration. Neon Auth must be enabled on a branch before migrating it (see `0001_link_carts_to_users.sql`).

## Editing products

The catalogue is seeded from `db/seed/categories.json` and `db/seed/products.json`. Both are validated by `db/seed/schema.ts` before anything is written. After editing them, run `npm run db:seed`, against `main` as well (set `DATABASE_URL`) to update production.

- `id` is the URL slug. Category `slug`s must match a product's `category`.
- Prices are in **pence** (`45` = £0.45).
- `options` is optional; include only the option types that apply. The first value of each option is the default.
- Unit price = `(basePrice + size.priceDelta) × packSize.quantity`. Colour and finish don't affect price.
- `colour` / `accent` are used to draw the placeholder marble when there's no photo.

The seed is safe to re-run. It upserts by slug and option label, and deletes options that were removed from the JSON (along with their variants and any cart lines using them). It creates any missing variants with demo stock and **never overwrites existing stock levels**. Change stock directly in the database, e.g. with `npm run db:studio`.

Every page reads the database on each request, so catalogue changes show up straight away.

## Adding product images

Until a product has a photo, a coloured SVG marble is shown instead (matching the selected colour option).

1. Put the image in `src/assets/products/` (`.jpg`, `.jpeg`, `.png`, `.webp` or `.avif`).
2. Add its file name to the product in `db/seed/products.json`, e.g. `"image": "classic-cats-eye.jpg"`, and run `npm run db:seed`. A missing file fails the seed.

Whenever `dev` or `build` starts, the `product-images` integration (`integrations/product-images.mjs`) resizes images to 800px wide and converts them to WebP in `public/product-images/`. That folder is generated and gitignored. Prebuilding the images means on-demand pages don't need a runtime image service on Cloudflare.

## Deploying to Cloudflare Workers

Production is served at **https://www.lostyourmarbles.co.uk**. The Worker is configured in `wrangler.jsonc`, which attaches the custom domain on deploy and turns off the `*.workers.dev` and preview URLs. Run `npm run generate-types` after changing it.

### CI/CD

- **CI** (`.github/workflows/ci.yml`) lints (Biome), type-checks, runs the unit tests and builds every pull request.
- **Deploy** (`.github/workflows/deploy.yml`) runs on every push to `main`, or manually from the Actions tab against `main`. It runs CI first and then deploys to the `production` GitHub environment. Each run shows under the repository's **Deployments** (in progress while running, then active or failed) and links to the live site. The deploy steps are:

1. `npm run build`
2. `npm run db:migrate` against the Neon `main` branch, but only if the `MIGRATION_DATABASE_URL` secret is set
3. `npx wrangler deploy`

Migrations run before the new Worker goes live, so they must stay compatible with the code that's already deployed. Deploys never run at the same time: a newer deploy waits for the current one to finish and replaces any deploy that's still waiting.

GitHub creates the `production` environment on the first deploy. To add required reviewers or restrict deploys to `main`, go to Settings → Environments → `production`.

### One-off setup

1. **Cloudflare:**
   - Add `lostyourmarbles.co.uk` as a zone in the same account as the Worker.
   - Create an API token from the "Edit Cloudflare Workers" template, scoped to that account and zone.
   - Proxy the apex domain (e.g. `AAAA` → `100::`) and add a Redirect Rule that sends `lostyourmarbles.co.uk/*` to `https://www.lostyourmarbles.co.uk/${1}` (301). Neon Auth checks the request origin, so the site must only be served from `www`.
2. **Neon `main` branch:**
   - Enable Auth (email and password, no email verification, matching `dev`).
   - Add `https://www.lostyourmarbles.co.uk` as a trusted domain.
   - Run the migrations (see "Changing the schema"), and the seed if the branch is empty.
3. **GitHub** (Settings → Secrets and variables → Actions → Repository secrets):

   | Secret                   | Value                                                       |
   | :----------------------- | :---------------------------------------------------------- |
   | `CLOUDFLARE_API_TOKEN`   | The API token from step 1                                   |
   | `CLOUDFLARE_ACCOUNT_ID`  | Your Cloudflare account ID                                  |
   | `MIGRATION_DATABASE_URL` | Optional. Neon `main` direct (non-pooled) connection string |

4. **Worker runtime secrets.** Set these once; they persist across deploys:

   ```sh
   npx wrangler login
   npx wrangler secret put DATABASE_URL             # the Neon "main" branch pooled connection string
   npx wrangler secret put NEON_AUTH_BASE_URL       # the "main" branch's Auth URL
   npx wrangler secret put NEON_AUTH_COOKIE_SECRET  # a new random value: openssl rand -base64 32
   npx wrangler secret put STRIPE_SECRET_KEY        # Stripe test-mode secret key (sk_test_…)
   npx wrangler secret put STRIPE_WEBHOOK_SECRET    # signing secret of the production webhook endpoint (whsec_…)
   ```

   The first `wrangler secret put` creates the Worker if it doesn't exist yet.

To deploy by hand instead, run `npm run build && npx wrangler deploy`.

The build doesn't need database access or secrets, because nothing is prerendered. Locally, the build copies `.dev.vars` to `dist/server/` for `astro preview`; `wrangler deploy` doesn't upload it, and it is never served.

## Design and accessibility

The look is a glassmaker's workshop: warm paper and soot-dark ink with a cobalt-glass accent, supported by brass and bottle-green, with Fraunces for headings and Public Sans for text. Both fonts are OFL-licensed `@fontsource-variable` packages served from this site through Astro's Fonts API (`astro.config.mjs`), so builds need no network and visitors make no third-party requests.

- `src/styles/global.css` defines the palette as Tailwind theme colours (`bg-paper`, `text-ink`, `text-muted`, `bg-cobalt`…) and turns off Tailwind's default palette, so `indigo-600` and friends don't exist. Its header comment lists each colour's contrast ratio.
- Reuse its component classes (`btn btn-primary`, `field`, `label`, `panel`, `notice notice-error`, `chip`, `option`, `cradle`, `eyebrow`, `heading-page`…) rather than restyling controls with one-off utilities.
- The site targets WCAG 2.2 AA: text contrast of at least 4.5:1, form-control borders and icons of at least 3:1, a visible 3px focus ring that the sticky header never covers, targets of at least 24px (most buttons and inputs are 44px), and state that never relies on colour alone (filter chips show a tick; empty rating stars are outlines). Motion is opt-in via `prefers-reduced-motion: no-preference`.

## Project structure

```text
.husky/                  # Git hooks: pre-commit (lint-staged + Biome), pre-push (CI checks)
.github/
├── copilot-instructions.md   # What Copilot code review focuses on
├── pull_request_template.md  # PR description template
├── skills/              # Copilot skills for the ticket → PR workflow (see "Development workflow")
└── workflows/
    ├── ci.yml           # CI: lint + type-check + unit tests + build (PRs; reused by deploy.yml)
    └── deploy.yml       # CD: runs CI, then deploys main to Cloudflare (production environment)
db/
├── migrations/          # Generated SQL migrations (commit these)
└── seed/                # Seed data, its Zod schema, the seed script and the demo customers (demo.ts)
e2e/                     # Playwright end-to-end tests (local only)
integrations/
└── product-images.mjs   # Prebuilds product photos as WebP
src/
├── actions/index.ts     # Auth, cart, checkout, wishlist, review and address book Astro Actions
├── assets/products/     # Product photos (see "Adding product images")
├── components/          # Astro (.astro) and React (.tsx) components
├── layouts/Layout.astro # Shared page shell; loads fonts and global styles
├── lib/
│   ├── auth/
│   │   ├── server.ts     # Managed Better Auth for the current request
│   │   └── redirect.ts   # Safe post-sign-in redirects (shared with the browser)
│   ├── cart-cookie.ts    # Legacy anonymous cart cookie (merged on sign-in)
│   ├── checkout.ts       # Delivery charge, postcode and order reference helpers (shared with the browser)
│   ├── db/
│   │   ├── schema.ts     # Drizzle schema (source of truth for migrations)
│   │   ├── client.ts     # Neon HTTP client
│   │   ├── addresses.ts  # Address book (saved delivery addresses and the default)
│   │   ├── catalog.ts    # Catalogue queries, including rating summaries
│   │   ├── cart.ts       # Cart queries + stock checks
│   │   ├── orders.ts     # Placing, paying, cancelling and listing orders
│   │   ├── reviews.ts    # Product reviews, helpful votes and the verified-purchase check
│   │   └── wishlist.ts   # Wishlist queries
│   ├── product.ts        # Shared types, pricing, stock and formatting helpers
│   ├── reviews.ts        # Review types, limits, sorting and label formatting (shared with the browser)
│   └── stripe.ts         # Stripe client, Checkout Sessions and order settlement
├── **/*.test.ts         # Vitest unit tests, next to the code they test
├── middleware.ts        # Catalogue loader, session, protected pages, legacy cart merge
├── pages/               # Routes (api/stripe/webhook.ts receives Stripe events)
├── styles/global.css    # Design tokens (palette, fonts) and shared component classes
└── stores/
    ├── cart.ts          # Browser cart store, synced with the server
    └── wishlist.ts      # Browser wishlist store, synced with the server
biome.json               # Biome formatter and linter config
drizzle.config.ts        # drizzle-kit config
playwright.config.ts     # Playwright config (starts or reuses the dev server)
scripts/use-neon-branch.ts # `npm run neon:use`: switch the local env to another Neon branch
vitest.config.ts         # Vitest config
wrangler.jsonc           # Cloudflare Worker config
```
