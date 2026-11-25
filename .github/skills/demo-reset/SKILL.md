---

name: demo-reset
description: Undo a rehearsal of the ticket → PR workflow, so the demo can be run again from a clean state. Closes the demo PR, deletes the feature branches, deletes the Neon preview branch, points the env back at dev, and cancels the Jira ticket. Use when asked to "reset the demo", "clean up the rehearsal" or "start the demo again".
---

# Reset a demo rehearsal

Only for rehearsals of work that **wasn't merged**. If the PR was merged, use `release-notes` instead: production already has the change.

## Steps

1. **Find what to reset.** Ask for the ticket key (`MARB-<n>`) if it isn't clear from the current branch. Then list:
   - the git branches matching `*MARB-<n>*`, local (`git branch --list`) and remote (`git ls-remote --heads origin`)
   - the PRs for the branch in **any** state (`gh pr list --head <branch> --state all --json number,url,state`). **If any is `MERGED`, stop**: the change is in production, so use `release-notes` instead.
   - the Neon branches named `preview/MARB-<n>` (`list_branches` with that search)
   - the Jira ticket and its status (`getJiraIssue`)

2. **Confirm.** Show the list and use the ask_user tool to confirm. Offer _Reset all_, _Keep the Jira ticket_ or _Cancel_. **Don't delete anything without confirmation.**

3. **Reset, in this order:**
   1. `gh pr close <n> --comment "Demo rehearsal: reset."`
   2. `git switch main && git pull --ff-only`, then `git branch -D <branch>` and `git push origin --delete <branch>`.
   3. `npm run neon:use -- <dev endpoint id from AGENTS.md>`. Never delete `main`, `dev` or the `preview/demo-*` fallback branch.
   4. Delete the Neon branch `preview/MARB-<n>`. Restart the dev server if it's running.
   5. Jira: only if the user chose _Reset all_, add the comment "Demo rehearsal reset" and transition the ticket to Done (or a "Won't do" status if one exists). If they chose _Keep the Jira ticket_, leave its status alone, or move it back to To Do if they ask. Never delete the issue.

4. **Report** what was removed. Then check that the working tree is clean and on `main` (`git status`), and that `.env` points at the `dev` endpoint (`grep -o 'ep-[a-z0-9-]*' .env`).
