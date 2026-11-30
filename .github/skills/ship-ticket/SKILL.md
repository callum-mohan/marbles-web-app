---

name: ship-ticket
description: Finish a MARB ticket. Run all the checks and the review-branch review, commit, push, open a GitHub PR with a full description and a Copilot review, then comment on Jira and move the ticket to In Review. Use when asked to "ship it", "open a PR", "raise the PR" or "finish MARB-123".
---

# Ship a ticket

The site, project and repo IDs are in the "Workflow" section of `AGENTS.md`. Work out the ticket key from the branch name (`feat/MARB-<n>-…`). If the branch is `main`, stop.

## Steps

1. **Read the ticket** (`getJiraIssue`) for its summary and acceptance criteria. The PR is checked against them.

2. **Run the checks.** Stop at the first failure, fix it and start again:

   ```sh
   npm run lint:fix
   npx biome ci
   npm run check
   npm test
   npm run build
   npm run test:e2e   # needs the dev server on the Neon preview branch (see start-ticket)
   ```

   Keep the pass counts (for example "Vitest 24 passed, Playwright 5 passed") for the PR description.

3. **Review.** Run the `review-branch` skill. Fix every **High** and **Medium** finding, then re-run the checks above. The exception is a finding the user has already rejected in this conversation: don't fix it, and list it with the user's reason in the PR's review notes. Mention any Low findings you left in the PR.

4. **Collect migration evidence**, only if `db/migrations/` changed. Use the Neon MCP server's `compare_database_schema` to compare the `preview/MARB-<n>` branch with `dev`, and keep the SQL diff for the PR.

5. **Commit.** Stage only the intended files (`git status` first; never add `.env`, `.dev.vars` or `code_reviews/`). Commit with:

   ```
   feat(MARB-<n>): <ticket summary, imperative>

   <2–4 lines: what changed and why>

   Refs: MARB-<n>
   Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
   ```

   Husky runs Biome on the staged files. **Never use `--no-verify`.**

6. **Push**: `git push -u origin HEAD`. The pre-push hook runs the CI checks. If it fails, fix the problem, make a new commit and push again.

7. **Open the PR.** Fill in `.github/pull_request_template.md` with:
   - the Jira link `https://<site>/browse/MARB-<n>`
   - a summary aimed at a reviewer
   - the changes grouped by area
   - an AC → evidence table
   - the migration notes and SQL diff (or "None")
   - the check results
   - screenshots, if there's a UI change: use Playwright `page.screenshot` and attach the file, or describe what to look at
   - review notes for the human reviewer: the riskiest lines to read first (`file:line`, and why), the plan's assumptions, the review's "Couldn't verify" items, rejected findings with the user's reason, and Low findings left

   Write the body to a temporary file outside the repo, then run:

   ```sh
   gh pr create --base main --title "feat(MARB-<n>): <summary>" --body-file <file>
   gh pr edit --add-reviewer @copilot
   ```

8. **Update Jira**: add a comment (`addOrEditJiraIssueComment`) with the PR URL, a one-paragraph summary and the check results. Then transition the ticket to **In Review** (`transitionJiraIssue`). If there's no In Review status, leave the ticket as it is and say so.

9. **Report** the PR URL and the ticket URL. Then run `gh pr checks --watch` and report the result. When Copilot's review arrives (`gh pr view --comments`), summarise it and offer to deal with the comments. After merge, the next step is `release-notes`.

## Guardrails

- Don't merge the PR in this skill. Merging deploys to production (see `deploy.yml`).
- Never force-push to `main`, and never use `--no-verify`.
- Never print or attach `.env` / `.dev.vars`.
