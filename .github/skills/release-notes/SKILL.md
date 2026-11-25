---

name: release-notes
description: After a MARB pull request is merged, check the production deploy, add a customer-facing entry to the Confluence "Release notes" page, close the Jira ticket, and clean up the Neon preview branch and the git branch. Use when asked to "write release notes", "close the ticket", "we merged MARB-123" or "wrap up the release".
---

# Release notes and wrap-up

The site, project, Neon and production IDs are in the "Workflow" section of `AGENTS.md`.

## Steps

1. **Find the merged PR.** Use the PR number or ticket key the user gives you, or the current branch:
   `gh pr view <n> --json number,title,url,state,mergedAt,mergeCommit,body,headRefName`
   If `state` isn't `MERGED`, stop. Merging is the user's decision.

2. **Check the deploy.**
   - `gh run list --workflow deploy.yml --branch main --limit 3`. Find the run for the merge commit, and if it's still running, `gh run watch <run id>`.
   - If it failed, stop: report the failing step (`gh run view <id> --log-failed`) and **don't** mark the ticket Done.
   - If it succeeded, check that https://www.lostyourmarbles.co.uk responds (`curl -sI`).

3. **Write the release-notes entry.** Write it for customers and the business, not for developers: no file names.

   ```markdown
   ## <date, e.g. 25 November 2026>: <feature title>
   <One or two sentences on what customers can now do.>
   - <user-visible change 1>
   - <user-visible change 2>

   Ticket: MARB-<n> · PR: #<n> · Release: <short sha>
   ```

4. **Update Confluence** with the Atlassian MCP server:
   - Use the page id from `AGENTS.md`. If it's missing, find the page titled "Release notes" (`searchConfluence` for `title = "Release notes"`).
   - Read it (`getConfluenceContent` with `detail: full`) and **add the new entry at the top**, below the intro and the divider, keeping the existing entries. Remove the "No releases recorded yet." placeholder if it's there.
   - Save it (`updateConfluenceContent`) with a version message such as `MARB-<n> release notes`.
   - If the page doesn't exist, ask which space to create it in, then create it (`createConfluenceContent`).

5. **Close the ticket**: add a comment with the release-notes link, the PR and the deploy run URL, then transition the ticket to **Done**.

6. **Update to `main`**: `git switch main && git pull --ff-only`. Check that `git log` contains the PR's merge commit, so `dev` gets exactly the migrations that production has.

7. **Clean up the local database setup.** Ask for confirmation first, because deleting a branch can't be undone:
   - `npm run neon:use -- <dev endpoint id>` to point `.env` and `.dev.vars` back at `dev`.
   - `npm run db:migrate` (from the updated `main`), so `dev` gets the merged migration too. Production already has it from the deploy.
   - Delete the Neon branch `preview/MARB-<n>` (find its id with `list_branches`, search `preview/MARB-<n>`). **Never delete `main` or `dev`.**
   - Restart the dev server if it's running.

8. **Delete the feature branch**: `git branch -d <feature branch>`.

9. **Report**: the Confluence page URL, the ticket status, the deploy result and what was cleaned up.
