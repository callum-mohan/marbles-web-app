---

name: review-branch
description: Static code review of the current branch against origin/main, using this repository's rules from AGENTS.md, saved as a report in code_reviews/. Use before opening a PR, or when asked to "review my changes", "review this branch" or "code review". A slimmed-down repo version of the local-code-review skill.
---

# Review the current branch

A reviewer's eye on the diff before it goes to a PR. **Report, don't fix**: list the findings, and let the user (or `ship-ticket`) decide what to change.

## Steps

1. **Collect the change.** Run `git fetch -q origin main`, then:
   - `git --no-pager diff --stat origin/main...HEAD` and `git --no-pager diff origin/main...HEAD` for the committed changes
   - `git --no-pager diff HEAD` for uncommitted changes, if any
   - `git ls-files --others --exclude-standard` for **new files that aren't tracked yet** (new code and tests before the first commit). Read each one in full and review it as an addition.
   - The ticket key from the branch name (`MARB-<n>`). If you can, read its acceptance criteria with the Atlassian MCP server (`getJiraIssue`).
2. **Read around the diff.** Open a changed file only when the diff alone can't answer a checklist question, for example how a function you're changing is called.
3. **Check every item** in the checklist below. Each finding must point to a `file:line` in the diff, say what could actually go wrong, and say how you checked it (for example "read the caller in `src/actions/index.ts`" or "from the diff only"). Skip style nits that Biome would catch. List anything a static review can't settle, such as behaviour that needs the database or a browser, under "Couldn't verify" rather than guessing.
4. **Write the report** to `code_reviews/<branch-name>.md` (git-ignored) using the format below, and print a short summary in the chat.

## Checklist

**Correctness**

- Does the change meet each acceptance criterion? List any that aren't met.
- Edge cases: empty states, repeated submissions or double clicks, concurrent requests, deleted products or users.
- SQL: are permission checks in the _same statement_ as the write (like `saveReview`'s purchase check), so they can't race?

**Security and auth** (`AGENTS.md` › Auth)

- Is every action that changes data guarded with `requireUser`, and does it scope rows to that user's id?
- Does it trust any ids or prices sent by the browser? Prices must come from the catalogue on the server.
- Are redirects passed through `safeRedirect()`? Are new signed-in pages added to `PROTECTED_PATHS`?
- No auth client in the browser, and no secrets in code or logs.

**Data and migrations** (`AGENTS.md` › Database)

- Was the migration generated (`npm run db:generate`), not hand-edited? Don't edit applied migrations.
- Is it additive, and so safe for the Worker that's already deployed (no renames or drops)?
- Foreign keys with the right `onDelete`, unique constraints for "one per user", and indexes for the new lookups.
- Does runtime code use `getDb()` (Workers-compatible), not `pg`?

**Orders and stock** (only if touched)

- Are status changes made only through `src/lib/db/orders.ts`, only from `pending`, and safe to repeat?
- Do stock changes happen in the same statement as the order change?

**UI and accessibility**

- Does it work without JavaScript where similar features do (plain forms posting to Actions)?
- Labels and accessible names, `aria-pressed` / `aria-live` where state changes, visible focus, and the right heading order.
- Does it follow the existing classes and components (`btn`, `link`, `notice`, …)?

**Tests and docs**

- Are there unit tests for new pure logic and an e2e test for each new flow? Would they fail without the change?
- Are the README's "Features" / "Architecture" sections updated?

## Report format

```markdown
# Review: <branch> (<MARB-n>)

**Verdict:** Ready / Ready after fixes / Needs rework
**Scope:** <N files, +A −D>

## Findings

| #   | Severity | Where                | Problem | How checked | Suggested fix |
| --- | -------- | -------------------- | ------- | ----------- | ------------- |
| 1   | High     | `src/lib/db/x.ts:42` | …       | …           | …             |

## Acceptance criteria

| AC  | Met? | Evidence |
| --- | ---- | -------- |

## Couldn't verify

- <what a person should check by hand or by running something, and why the review couldn't check it. Write "Nothing" if that's true.>

## Good things

- <1–3 things done well, so the review is balanced>
```

Severity:

- **High**: a bug, a security issue, data loss, or a broken acceptance criterion.
- **Medium**: a likely bug or a missing test.
- **Low**: clarity or maintainability.

If there are no findings, say so plainly. Don't invent issues.
