---

name: start-ticket
description: Start work on a Jira ticket in the MARB project. Reads the ticket, moves it to In Progress, creates the git branch and an isolated Neon preview database branch, points the local env at it, and agrees an implementation plan before coding. Use when asked to "start MARB-123", "pick up a ticket" or "work on <ticket>".
---

# Start a ticket

The site, project and Neon IDs are in the "Workflow" section of `AGENTS.md`.

## Steps

1. **Read the ticket** with the Atlassian MCP server (`getJiraIssue`): summary, description, acceptance criteria, comments and status. If it has no acceptance criteria, stop and suggest improving it with the `jira-ticket` skill.

2. **Check the working tree.** Run `git status --porcelain`. If there are uncommitted changes, stop and ask what to do with them. Otherwise run `git switch main && git pull --ff-only`.

3. **Create the branch**: `git switch -c feat/MARB-<n>-<slug>`. Use `fix/` for bugs. The slug is 2–5 words in kebab-case from the summary.

4. **Update Jira.** Assign the ticket to the current user (`atlassianUserInfo` gives the account id) and transition it to **In Progress** (`transitionJiraIssue`; if it needs a transition id, look up the available transitions first).

5. **Create a Neon preview branch** with the Neon MCP server. Do this for every ticket, so that migrations, demo data and e2e tests never touch the shared `dev` branch:
   - `create_branch` in the Neon project, with `name: preview/MARB-<n>` and `parent_id` set to the `dev` branch id.
   - `list_branch_computes` for the new branch, to get its read-write endpoint id (`ep-…`).
   - `npm run neon:use -- <endpoint id>`. This rewrites the endpoint in `.env` and `.dev.vars`. Child branches keep the parent's credentials and Neon Auth users, so nothing secret changes. **Never print or open `.env` / `.dev.vars`.**
   - Check it with `grep -o 'ep-[a-z0-9-]*' .env`.
   - If the dev server is running, restart it (`astro dev stop`, then `astro dev --background`).
   - The demo customers come with the branch. If they're missing, run `npm run db:seed:demo`.

6. **Plan, then wait for approval.** Explore the code the ticket touches, then post a plan with these sections:
   - **Changes**: one bullet per file, saying what changes and why.
   - **Data**: schema changes, the migration, and why it's safe for the Worker that's already deployed.
   - **Assumptions**: each decision you made that the ticket and the code don't settle (for example "a vote can be taken back" or "guests see the count"), so the user can confirm or correct it. Write "None" if there aren't any.
   - **Acceptance criteria → tests**: a table mapping each AC to the code that meets it and the test that proves it.
   - **Risks / questions**.

   Ask for approval with the ask_user tool (_Go ahead_ / _Change the plan_). If the user changes the plan, update it and show it again. Don't edit code before approval.

7. **Comment on the ticket** (`addOrEditJiraIssueComment`) with the branch name, the Neon preview branch name, and the plan's bullet list and assumptions as approved.

8. **Implement** following `AGENTS.md`:
   - For schema changes, edit `src/lib/db/schema.ts`, run `npm run db:generate -- --name <slug>`, then `npm run db:migrate`. Check first that `.env` is on the preview endpoint.
   - Write the tests from the plan alongside the code, and run them as you go: `npm test`, and `npm run test:e2e` with the dev server running.
   - Update the README's "Features" / "Architecture" sections.

9. When everything passes, suggest the next step: `ship-ticket`.
