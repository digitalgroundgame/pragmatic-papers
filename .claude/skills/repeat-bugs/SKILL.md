---
name: repeat-bugs
description: Monthly sweep of the last merged pull requests for problems that got past the author more than once, each proposed as a test, a lint rule or a line for the code-review skill. Use when asked for the repeat-bug sweep, or to find what review keeps catching.
---

# Repeat-bug sweep

Find problems that came up in at least two recently merged pull requests and
aren't yet caught by a check, and propose a check for each. The sweep
proposes; a maintainer picks. It changes no code, opens no pull request and
edits no issue besides its one comment.

## 1. Gather

```bash
node scripts/review-sweep.ts 50 > /tmp/sweep.md
```

The script reads the last 50 pull requests merged into `dev` through
`gh api` (REST; GraphQL is blocked in cloud sessions) and prints, for each:
the notes people and Claude's review left, the commits pushed after the
first note (the fix-ups), and the pull request it reverts, if any. The file
is large: read it a part at a time rather than whole.

## 2. Find what repeats

A problem counts when all of these hold:

- It appears in **two or more** pull requests, as a review finding, a
  maintainer's comment, a fix-up commit or a revert.
- It was real: the author fixed it or the pull request was reverted. Leave
  out findings that were dismissed, and manual checks that passed.
- It is one kind of mistake, not one topic. "Missing `await` on a Payload
  call" repeats; "comments on the docs plugin" doesn't.

Then check it isn't already covered, by reading rather than assuming:

- CI: `.github/workflows/ci.yml`, the tests in `tests/scripts/` and
  `src/__tests__/`, and `eslint.config.mjs`.
- The review skill: `.claude/skills/code-review/SKILL.md`.
- An earlier sweep: the comments on the sweep's issue.

A problem the review skill already names but still caught twice is worth
listing only when a test or lint rule could catch it before review does.

## 3. Propose

For each problem, pick the cheapest check that would have caught every case:

1. a **lint rule** (an existing ESLint rule or `no-restricted-syntax`
   pattern) when the mistake is visible in one file's syntax;
2. a **test** when it's a property of the repo (a config, a workflow, a list
   that must stay in step with another);
3. **one line for the code-review skill** when it takes judgement.

Skip a problem when the only possible check costs more upkeep than the
mistake costs: say so in one line instead of proposing it.

## 4. Report

Post one comment on the sweep's issue (#1671 unless told otherwise) with
`gh api -X POST repos/<owner>/<repo>/issues/<number>/comments -f body=...`:

```md
## Repeat-bug sweep, <month year>

Read <n> pull requests merged <first date> to <last date>.

### 1. <the mistake, in one line>

Seen in #a, #b (and #c). <What went wrong, one or two sentences.>
**Proposed check:** <lint rule | test | review-skill line>: <what it is, concretely>.

### Considered and left out

- <problem>: <why: already covered by X, seen once, or not worth a check>.
```

At most five proposals, the ones that cost the most review rounds. If
nothing repeats, say so in one line; don't lower the bar to fill the list.
End the comment with the footer the repository's instructions ask for.
