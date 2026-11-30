---

name: jira-ticket
description: Turn a one-line feature idea or bug report into a well-formed Jira ticket in the MARB project, grounded in this codebase, and create it only after the user approves the draft. Use when asked to "write a ticket", "create a Jira story", "raise a bug", or to start new work from an idea.
---

# Write a Jira ticket from an idea

Turns an idea such as "customers want to mark reviews as helpful" into a ticket a developer, or an agent, can build from. The site, project and other IDs are in the "Workflow" section of `AGENTS.md`.

## Steps

1. **Understand the idea.** If it's unclear who the feature is for or what "done" looks like, ask _one_ clarifying question with the ask_user tool. Don't ask about things you can find out from the code.
2. **Ground it in the code.** Read the "Features" and "Architecture" sections of `README.md`, then find the files the change would touch. Search for the feature's nouns, for example `productReviews` or `ProductReviews.astro`. Note:
   - the existing patterns to follow (for example "plain HTML form posting to an Astro Action, like `reviews.save`")
   - whether the schema changes (a new migration), and whether pages, actions or `PROTECTED_PATHS` change
   - any rules from `AGENTS.md` that apply (auth, orders, stock, migrations)
3. **Draft the ticket** using the template below. Keep it short: a reviewer should be able to read it in a minute. When neither the idea nor the code settles a decision (for example, whether a vote can be taken back), don't guess: put it under "Open questions".
4. **Show the draft and get approval.** Print the full draft in the chat, then use the ask_user tool to ask "Create this ticket in MARB?", offering _Create it_, _Change something_ (free text) and _Cancel_. If there are open questions, repeat them in the question so the user can answer them in _Change something_. Turn each answer into an acceptance criterion or an "Out of scope" item, then show the draft again. **Never create the ticket without explicit approval.**
5. **Create it** with the Atlassian MCP server (`createJiraIssue`) on the site in `AGENTS.md`, in project `MARB`:
   - Issue type `Story` for features, `Bug` for defects. If the project doesn't have that type, use `Task`.
   - Summary: the title from the template.
   - Description: the rest of the template, in Markdown.
   - Labels: `copilot`, plus an area label such as `reviews`, `checkout` or `catalogue`.
6. **Report back** with the ticket key and its URL (`https://<site>/browse/MARB-<n>`). Suggest the next step: `start-ticket MARB-<n>`.

## Ticket template

```markdown
# <Title: imperative, at most 70 characters, e.g. "Let customers mark reviews as helpful">

## User story

As a <type of user>, I want <capability>, so that <benefit>.

## Background

<1–3 sentences: why now, and what exists today (link to the README section or page).>

## Acceptance criteria

- **AC1** Given <context>, when <action>, then <observable result>.
- **AC2** …
  <Cover the happy path, permissions (guest, signed in, owner), edge cases (empty, limits, repeats) and accessibility (works without JavaScript, keyboard, screen reader text).>

## Technical notes

- Files likely to change: `<path>` – <why>
- Data: <new table or columns, constraints, indexes; "additive migration only">
- Follow: <existing pattern to copy>
- Rules: <relevant AGENTS.md rules>

## Out of scope

- <things a developer might reasonably assume are included>

## Open questions

- <decisions for a person to make, which the idea and the code don't settle. Write "None" if there aren't any.>

## Test plan

- Unit (Vitest): <pure logic to test>
- E2E (Playwright, `e2e/`): <user flows, one per acceptance criterion where practical>
- Manual: <anything visual>

## Definition of done

- [ ] Acceptance criteria met, with tests
- [ ] `biome ci`, `astro check`, `npm test`, `astro build` and `npm run test:e2e` pass
- [ ] README "Features" / "Architecture" updated
- [ ] PR reviewed (Copilot plus a human)
```

## Good practice

- Each acceptance criterion should be testable. Prefer "the count shows 3" over "the count updates correctly".
- Put solution ideas in "Technical notes", not in the user story.
- Be specific or leave it out. No filler criteria such as "works correctly" or "is user-friendly", and no files, tables or patterns you haven't seen in the code.
- If the idea is too big for one PR (more than about a day), propose splitting it and draft only the first ticket.
