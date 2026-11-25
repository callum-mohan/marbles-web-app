# Copilot instructions

Follow `AGENTS.md` for how to build, test and work in this repository.

## Code review focus

When reviewing pull requests, prioritise problems that could hurt customers or data over style (Biome enforces style in CI):

- **Auth:** actions that change data must call `requireUser` and scope rows to that user's id. Any redirect target goes through `safeRedirect()`. New signed-in pages belong in `PROTECTED_PATHS`. Never add a browser auth client.
- **Permission checks in SQL:** checks such as "has bought the product" or "isn't their own review" must happen in the same SQL statement as the write, so they can't race.
- **Money and orders:** prices come from the catalogue on the server, never from the browser. Order status changes only through `src/lib/db/orders.ts`, only from `pending`, and must be safe to repeat. Stock changes go in the same statement as the order change.
- **Migrations:** generated with `npm run db:generate`, never hand-edited after being applied, and additive only (the deploy migrates production before the new Worker goes live).
- **Cloudflare Workers:** runtime code queries through `getDb()` (`drizzle-orm/neon-http`), not `pg` or Node-only APIs.
- **Accessibility:** forms work without JavaScript, controls have accessible names, and state changes are announced.
- **Tests:** new behaviour has a Vitest unit test (pure logic) or a Playwright e2e test (user flows) that would fail without the change.

Check the PR against the acceptance criteria in the linked Jira ticket and the PR description's AC table.
