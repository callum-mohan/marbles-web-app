# Demo script: from a one-line idea to a reviewed PR

You take one feature, **"Was this review helpful?"**, from an idea to a Jira ticket, a branch with its own database, working code with tests, a local review, and a PR with a Copilot review. Copilot does each step with the skills in [`.github/skills/`](.github/skills/), and you make the decisions at each gate.

**Audience:** first-year students. **The message:** the AI does the typing; the human decides what to build, checks the evidence and owns the result. Each act shows one of three habits:

1. **Context in.** The AI works from the project's rules (`AGENTS.md`) and step-by-step skills, so it doesn't have to guess.
2. **Decisions at gates.** It stops before anything that matters, and you _change_ its work, not just approve it.
3. **Evidence out.** Tests you've seen fail, review findings you've checked, and lines you can explain.

**Time:** about 45 minutes (5 setup, 30–35 live, 5–10 Q&A). If live coding runs long, use [Fallback](#fallback-skip-to-finished-code).

| Act | What the audience sees                                          | Habit        | Skill           | Time  |
| --- | --------------------------------------------------------------- | ------------ | --------------- | ----- |
| 0   | Slop: the same idea, with no context                            | Context in   | none            | 3 min |
| 1   | The shop, and what the AI is told                               | Context in   | none            | 3 min |
| 2   | Idea → ticket draft → the room changes it → created             | Decisions    | `jira-ticket`   | 5 min |
| 3   | Ticket In Progress, branch, sandbox database; you change a plan | Decisions    | `start-ticket`  | 4 min |
| 4   | Copilot writes code, migration and tests; you read risky lines  | Evidence out | `start-ticket`  | 6 min |
| 5   | Break it on purpose: a test fails                               | Evidence out | none            | 3 min |
| 6   | Local review; you accept one finding and reject another         | Decisions    | `review-branch` | 3 min |
| 7   | PR opened, Copilot reviews it; the merge is yours               | Decisions    | `ship-ticket`   | 3 min |
| 8   | Who decided what, and a checklist for their own work            | All three    | none            | 2 min |
| 9   | _Optional, usually skipped:_ merge, deploy, release notes, Done | none         | `release-notes` | 5 min |

> **The decision list.** Keep a list on a whiteboard (or a slide you edit live) with two columns, _I decided_ and _Copilot decided_. Add to it at each gate. It's the payoff in Act 8.

> **The ticket key.** The script uses `MARB-21`, the next free key at the time of writing. Each rehearsal uses up a key, so use the one Act 2 gives you.
>
> **Slash commands.** Each skill is a slash command named after it, for example `/start-ticket MARB-21`. Typing the command makes it obvious to the audience which skill is running. Asking in plain English ("Start MARB-21") also works, because Copilot matches the request to the skill's description.

---

## Before the session (T-30 minutes)

Run these one at a time in a terminal and check each result.

```sh
cd ~/marbles-web-app
git switch main && git pull --ff-only
git status --short                       # expect: nothing
```

```sh
grep -o 'ep-[a-z0-9-]*' .env             # expect: ep-fancy-paper-zaghc4ko (the dev branch)
```

If it's anything else, point it back at `dev`:

```sh
npm run neon:use -- ep-fancy-paper-zaghc4ko
```

Check nothing is left over from a rehearsal (both should print nothing). If anything shows up, run [Reset](#reset-after-a-rehearsal) first.

```sh
git branch --list '*MARB-*'; git ls-remote --heads origin '*MARB-*'
gh pr list --state open
```

Check the feature isn't already in production:

```sh
git grep -q review_votes origin/main -- src || echo "OK: not on main yet"
```

Tools, dependencies and tests:

```sh
node -v                                  # expect v24.x (see .nvmrc)
gh auth status
npm ci
npm test
npx playwright install chromium
```

Start the dev server and check production is up:

```sh
npx astro dev --background
npx astro dev status
curl -sI https://www.lostyourmarbles.co.uk | head -1      # expect HTTP/2 200
```

Check that Copilot can reach Jira and Neon. Paste this into Copilot chat:

```text
List the To Do tickets in the MARB Jira project, and the branches in Neon project quiet-waterfall-18861747. Don't change anything.
```

Check the skills are loaded: type `/` in Copilot chat and look for `/jira-ticket`, `/start-ticket`, `/review-branch`, `/ship-ticket`, `/release-notes` and `/demo-reset`. If they're missing, run `/skills` to see which skills it found.

**Prepare the slop example for Act 0** (once, the day before is fine). Use a chat that can't see this repo, such as a new Copilot chat with no folder open or any general chatbot, and paste:

```text
Write a Jira ticket for this: customers want to mark other people's reviews as helpful, so the most useful reviews stand out on the product page.
```

Save the answer as a screenshot or a file outside the repo, such as `~/Desktop/slop-ticket.md`. Don't edit it to look worse: the point is that it looks plausible. Read it and note two or three problems to point at (see Act 0).

**Open in the editor** for Act 1: [`AGENTS.md`](AGENTS.md) and [`.github/skills/jira-ticket/SKILL.md`](.github/skills/jira-ticket/SKILL.md).

**Open these tabs**, in this order:

0. The slop example
1. The shop: http://localhost:4321/products/classic-cats-eye
2. Jira board: https://marbles-demo.atlassian.net/jira/software/projects/MARB/boards/2
3. Neon branches: https://console.neon.tech/app/projects/quiet-waterfall-18861747/branches
4. GitHub PRs: https://github.com/callum-mohan/marbles-web-app/pulls
5. _(Act 9 only)_ Release notes: https://marbles-demo.atlassian.net/wiki/spaces/MARB/pages/262338

**Screen:** increase the editor and terminal font size, turn notifications off, and close any `.env` or `.dev.vars` tab. Those files hold credentials, so never open them on screen. Have Ada's password (`DEMO_PASSWORD`) ready in your password manager. Draw the empty decision list (_I decided_ / _Copilot decided_) on the whiteboard.

---

## Act 0: what slop looks like (3 min)

Show the slop example (tab 0). "I gave an AI one line and nothing else. It looks professional. Is it any good?"

Ask the room to spot the problems. What you find will vary, but look for:

- **Made-up details:** files, frameworks or tables this project doesn't have.
- **Criteria you can't test:** "the feature works correctly", "it's user-friendly".
- **Missing the awkward cases:** can I vote on my own review? Twice? When I'm signed out?
- **Padding:** long sections that say nothing specific to this shop.

"Slop is output that nobody grounded in the real context and nobody checked. The rest of the demo is how to avoid it."

---

## Act 1: the app, and what the AI is told (3 min)

Show tab 1, the Classic Cat's Eye page.

- "A demo marble shop: Astro on Cloudflare Workers, Neon Postgres, Neon Auth and Stripe in test mode."
- Scroll to **Reviews**: Ada, Grace and Alan have all reviewed it. "Which review should I trust? There's no way to tell."
- Sign in as **Ada Lovelace**, `ada.demo@example.com`. She's the customer we'll use throughout.

Then switch to the editor:

- `AGENTS.md`: "The project's rules, written for the AI. They're the same rules a new developer would get." Point at a few in "Workflow" and "Database": never open `.env`, never write to the production database, migrations only add things.
- `.github/skills/jira-ticket/SKILL.md`: "A skill is just a Markdown checklist." Point at step 4: **never create the ticket without explicit approval**. "You could write one of these for your own projects."

---

## Act 2: idea → Jira ticket (5 min)

Paste into Copilot chat the same idea as in Act 0:

```text
/jira-ticket customers want to mark other people's reviews as helpful, so the most useful reviews stand out on the product page.
```

Talking points while it works:

- It reads the README and the code first, so the ticket names real files and patterns (`ProductReviews.astro`, the `reviews.save` action, `PROTECTED_PATHS`). Compare with Act 0.
- The acceptance criteria are Given/When/Then, so each one can become a test.
- Anything it can't settle from the code goes under **Open questions**, instead of a guess.

**Gate 1: the room decides.** Read the acceptance criteria and the open questions aloud, and ask: "What's missing? What would you change?" Choose **Change something**, type the room's answer, and show the redrafted ticket. Then choose **Create it**. Add the change to _I decided_.

If nobody speaks up, use one of these:

- If the draft sorts reviews by most helpful, move that to **Out of scope** as a follow-up ticket: "Keep the first PR small." (The fallback code doesn't sort either.)
- Answer one of its open questions, for example "Yes, customers can take their vote back."
- "Add an AC: a signed-out shopper who tries to vote is asked to sign in, then brought back to the review."

Show tab 2: the new ticket in **To Do**, labelled `copilot`.

---

## Act 3: start the ticket and agree the plan (4 min)

```text
/start-ticket MARB-21
```

Talking points:

- The ticket moves to **In Progress** and is assigned to you (refresh tab 2).
- It makes a git branch `feat/MARB-21-…` and a **Neon preview branch** `preview/MARB-21`: "its own copy of the database, a sandbox. Whatever goes wrong in the next ten minutes can't touch anyone else's data." Refresh tab 3. Keep this to one sentence; skip the env-file details.

**Gate 2: change the plan.** It posts a plan (changes, data, assumptions, AC → tests, risks) and waits. Read the **Assumptions** section aloud: "These are its guesses. That's exactly what I need to check." Choose **Change the plan** and correct or confirm at least one thing. "Changing a plan costs a sentence. Changing the code later costs an afternoon."

If nothing in the plan stands out, use one of these (both match the fallback code):

- "Set the vote rather than toggling it, so a double click or a resent form can't count twice."
- "Check the not-your-own-review rule in the same SQL statement as the insert, not in a separate query first." (That's the race-condition rule in `AGENTS.md`.)

Check the updated plan, then choose **Go ahead**. Add the change to _I decided_.

---

## Act 4: implementation, and reading the risky lines (6 min)

Copilot edits the schema, generates the migration, writes the action, the UI and the tests, and runs them. While it works:

- "It follows `AGENTS.md`: the migration only adds things, the permission check is in the same SQL statement as the write, and it's a plain HTML form, so it works without JavaScript."
- "It writes the tests from the plan's AC → tests table, so each test traces back to something we agreed at Gate 1."

When it says everything passes, show the feature in tab 1 (reload): click **Helpful** on Grace's review, show the count change, and show there's no button on Ada's own review.

**Read the risky lines.** "Passing tests aren't the end. If I can't explain a line, I can't ship it, and the same goes for your coursework."

- Open the generated migration in `db/migrations/` and show it only adds a table.
- Ask Copilot:

  ```text
  Show me the line that stops a customer voting on their own review, and explain it in two sentences.
  ```

  Then open the file yourself and check its answer against the code. Don't take the explanation on trust. (In the fallback code it's the `r.user_id <> ${vote.userId}::uuid` condition in `setHelpfulVote`, in `src/lib/db/reviews.ts`.)

> **Running over 6 minutes?** Go to [Fallback](#fallback-skip-to-finished-code), then carry on from "Read the risky lines".

---

## Act 5: break it on purpose (3 min)

"Every test passed. How do I know the tests test anything? A test you've never seen fail hasn't proved anything."

1. In the editor, delete the condition you found in Act 4 **by hand** (not with Copilot) and save. In the fallback code, delete `and r.user_id <> ${vote.userId}::uuid` from the insert in `setHelpfulVote`.
2. Run only the test for that rule:

   ```sh
   npx playwright test -g "own review"
   ```

   In the fallback code it's "customers cannot vote on their own review" in `e2e/review-helpful.spec.ts`. For live code, use the test name from the plan's AC → tests table.

3. It fails: the server accepted Ada's vote on her own review. "Good. Now I trust that test."
4. Undo the edit (<kbd>Cmd</kbd>+<kbd>Z</kbd>) and save. Don't use `git restore`: nothing is committed yet, so it could throw away Copilot's work too.
5. The broken run saved a real vote on Ada's own review, so the test will keep failing until it's gone. "This is why it ran on a sandbox database." Ask Copilot, and check its SQL before you approve it:

   ```text
   The broken test run saved a helpful vote by a customer on their own review. On the Neon branch the env points at (never dev or main), show me the SQL to delete votes that customers made on their own reviews, and wait for my OK before running it.
   ```

   For the fallback schema, the right answer is `delete from review_votes v using product_reviews r where r.id = v.review_id and r.user_id = v.user_id;`.

6. Run the test again. It passes.

---

## Act 6: local review, and deciding what's real (3 min)

```text
/review-branch
```

- It checks the diff against the repo's own rules (auth, SQL races, migrations, accessibility, tests) and saves a report.
- Each finding says **how it was checked**, and a **Couldn't verify** list says what still needs a person.
- "It reports, it doesn't fix. I decide what's real."

Show the report:

```sh
ls code_reviews/
```

**Triage.** Go through the findings with the room: is each one real? Accept one, and reject (or downgrade) another with a reason. Then tell Copilot, for example:

```text
Accept finding 1. Reject finding 3, because <reason>. Don't fix rejected findings; list them with the reason in the PR's review notes.
```

- If every finding is right, say so, and show how you checked one.
- If there are no findings, ask: "Is that believable? What's on the Couldn't verify list?" An AI reviewing an AI's code isn't the same as a person reviewing it.

Add the decisions to _I decided_.

---

## Act 7: ship it (3 min)

```text
/ship-ticket MARB-21
```

Talking points:

- It runs every check and the review again, fixes the findings you accepted, and leaves the ones you rejected.
- The commit has a `Co-authored-by: Copilot` line. "It says openly that AI helped. Do the same in your own work, wherever your module allows AI."
- The PR's **Review notes** tell a human reviewer what to read first: the riskiest lines, the assumptions and anything not verified.
- It requests a **Copilot review** and moves the ticket to **In Review** with a comment.

Show the result:

```sh
gh pr view --web
```

When Copilot's review arrives (a minute or two):

```sh
gh pr view --comments
```

"That's a second AI opinion, not a sign-off. A person approves and merges, and merging deploys to production, so the skill won't do it." Refresh tab 2: the ticket is in **In Review**, with comments from each step.

**Stop here** unless you're doing Act 9.

---

## Act 8: who decided what (2 min)

Show the decision list. "Copilot typed nearly all of the code. Now look at who made the decisions." By now _I decided_ should hold: what's in and out of scope, the acceptance criteria, the plan change, which lines to read and break, which findings were real, and whether to merge.

Leave them with a checklist for their own work (on a slide, if you have one):

1. **Give it context:** the brief, your code, the rules. No context, slop.
2. **Ask for a plan before code**, and change it.
3. **Own "done".** Decide the acceptance criteria before the AI writes anything.
4. **Read every line.** If you can't explain it, don't hand it in.
5. **Make a test fail** to prove it tests something.
6. **Say when you used AI**, and follow your module's rules on it.

---

## Act 9 (optional): merge and release notes (5 min)

Usually skip this with students. Only do it if you want to ship to production live. After this the feature is live, so the next run needs a different idea (see [Other ideas](#other-ideas-for-a-re-run)).

```sh
gh pr merge --merge
gh run watch "$(gh run list --workflow deploy.yml --branch main --limit 1 --json databaseId -q '.[0].databaseId')"
```

```text
/release-notes MARB-21
```

- It checks the deploy, writes a customer-facing entry at the top of the Confluence page (tab 5), closes the ticket, points the env back at `dev`, migrates `dev`, and deletes the preview branch (it asks first).
- Show it on production: https://www.lostyourmarbles.co.uk/products/classic-cats-eye

---

## Fallback: skip to finished code

The finished feature is on the `demo/fallback-review-helpful` branch, and its database is the Neon branch `preview/demo-fallback-review-helpful` (endpoint `ep-morning-waterfall-za4i76ar`), which already has the migration. Use them if live coding stalls. You stay on your `feat/MARB-21-…` branch, so the rest of the demo works as normal.

Stop Copilot, then set aside its partial work:

```sh
git stash push --include-untracked -m "MARB-21 partial"
```

Copy in the finished code:

```sh
git checkout demo/fallback-review-helpful -- $(git diff --name-only origin/main...demo/fallback-review-helpful)
git status --short
```

Point the env at the fallback database (Copilot may have already migrated the preview branch with its own version), and restart the dev server:

```sh
npm run neon:use -- ep-morning-waterfall-za4i76ar
npx astro dev stop && npx astro dev --background
npm test && npm run test:e2e
```

Tell Copilot what changed, then carry on from "Read the risky lines" in Act 4:

```text
I've replaced the work on this branch with the finished code from demo/fallback-review-helpful and pointed the env at the Neon branch preview/demo-fallback-review-helpful, which already has the migration. Use that branch instead of preview/MARB-21 from now on.
```

**If Copilot, Jira or Neon is unreachable:** narrate from the finished branch instead.

```sh
git --no-pager log -1 demo/fallback-review-helpful
git --no-pager diff --stat origin/main...demo/fallback-review-helpful
git --no-pager diff origin/main...demo/fallback-review-helpful -- db/migrations/0004_review_helpful_votes.sql src/lib/db/reviews.ts
```

---

## Reset after a rehearsal

Only for runs that **weren't merged**. Paste into Copilot chat:

```text
/demo-reset MARB-21
```

It lists what it will remove and asks first. It closes the PR, deletes the git branches and `preview/MARB-21`, points the env back at `dev` and closes the ticket. It never deletes `main`, `dev` or `preview/demo-fallback-review-helpful`.

If you used the fallback, also drop the stashed partial work:

```sh
git stash list
git stash drop "stash@{0}"               # only if it's the "MARB-21 partial" entry
```

The fallback database is kept between runs, so check that Act 5 didn't leave a vote on Ada's own review there. If it did, the next run's "own review" test fails. In the Neon console (tab 3), open the SQL Editor on `preview/demo-fallback-review-helpful` and run:

```sql
delete from review_votes v using product_reviews r where r.id = v.review_id and r.user_id = v.user_id;
```

Then check you're back to the starting point:

```sh
git status --short && git branch --show-current          # expect: nothing, then main
grep -o 'ep-[a-z0-9-]*' .env                             # expect: ep-fancy-paper-zaghc4ko
npx astro dev stop && npx astro dev --background
```

<details>
<summary>Doing it by hand (git and GitHub only)</summary>

```sh
BRANCH=$(git branch --list '*MARB-21*' --format '%(refname:short)' | head -1); echo "$BRANCH"
gh pr list --head "$BRANCH" --state all          # stop if any PR is MERGED
gh pr close "$BRANCH" --comment "Demo rehearsal: reset."
git switch main && git pull --ff-only
git branch -D "$BRANCH"
git push origin --delete "$BRANCH"
npm run neon:use -- ep-fancy-paper-zaghc4ko
```

Then delete `preview/MARB-21` in the Neon console (tab 3) and move the ticket to Done in Jira with the comment "Demo rehearsal reset".

</details>

---

## Other ideas for a re-run

Tickets already in **To Do**, ready for `Start MARB-<n>`:

- MARB-17: Let customers buy a past order again
- MARB-18: Let customers cancel an unpaid order (shows the order-status and stock rules)
- MARB-19: Let shoppers filter the shop by colour and stock
- MARB-20: Drop the unused `saved_addresses` table (shows the "additive migrations only" rule)

## Quick reference

| What                | Value                                                                   |
| ------------------- | ----------------------------------------------------------------------- |
| Demo customer       | Ada Lovelace, `ada.demo@example.com`, `DEMO_PASSWORD`                   |
| Neon project        | `quiet-waterfall-18861747`                                              |
| `dev` endpoint      | `ep-fancy-paper-zaghc4ko`                                               |
| Fallback endpoint   | `ep-morning-waterfall-za4i76ar`                                         |
| Fallback git branch | `demo/fallback-review-helpful`                                          |
| Jira board          | https://marbles-demo.atlassian.net/jira/software/projects/MARB/boards/2 |
| Production          | https://www.lostyourmarbles.co.uk                                       |

Never write to the Neon `main` branch, and never open `.env` or `.dev.vars` on screen.
