# CI, releases and automation

## Releases

A release train (`.github/workflows/release-train.yml`, `scripts/release-train.ts`)
cuts a candidate after Wednesday's dev meeting and puts it live at midnight going into
Sunday, leaving a day to check production before Monday's articles. At midnight
Pacific going into Thursday it opens a "Bump package.json to vX.Y.Z" PR into `dev`
(the next **candidate**, versioned from commit prefixes: `!` major, `feat` minor,
anything else patch). Saturday at 16:00 UTC (8am PST, 9am PDT), once a merged
candidate has spent `SOAK_DAYS` (1) on staging, it opens a "Release X.Y.Z" PR into
`main` from a branch at that bump commit. At midnight Pacific going into Sunday it
merges that PR with a **merge commit** if a maintainer has approved it and its checks
are green; `release.yml` then
tags it. Unapproved, it waits for a person. Cron is UTC, so the midnight runs are at
08:00 UTC: midnight PST, 1am PDT. Only one candidate settles at a time, and the bump
lands on `dev` first, so nothing is back-merged. The exception is `pnpm hotfix`: a
candidate cut before a hotfix would conflict with `main`, so the train skips it and
cuts nothing until the hotfix is back-merged into `dev`. `pnpm release` remains for doing it by hand.

The merge queue squashes a PR into `dev` under its title, and those subjects are the prefixes
the train reads. The **PR title** check (`pr-title.yml`, `scripts/pr-title.ts`) fails a PR into
`dev` whose title isn't a conventional commit (or the `Revert "…"` GitHub's Revert button writes).
It also fails a `feat` that changes no help doc in `src/docs/`, unless the description has a line
`Docs: none, <reason>` (`scripts/pr-docs.ts`).

## Sentry errors and bugs to draft PRs

`.github/workflows/sentry-intake.yml` runs hourly: it files a GitHub issue (label `sentry`)
for each unresolved Sentry error matching `SENTRY_QUERY` (by default seen 3+ times in
production or staging and still happening, so one-off blips stay out) that no issue names yet,
open or closed, and that `.github/sentry-filter.json` doesn't keep out (levels, an optional
filter to errors with a frame in our code, and include/exclude patterns on title, culprit,
exception type, message, URL or transaction, seeded with known noise). The issue starts with the `Sentry Issue: [SHORT-ID](link)` line Sentry's own
integration writes, which is how either finds the other. `.github/workflows/sentry-fix.yml`
then has Claude triage it as fix, noise, duplicate or needs-info, say so in a comment and
retitle the issue; for a fix it opens a draft PR into dev (branch `claude/sentry-<issue>`,
pushed with the release App's token so its checks run), assigned to `SENTRY_FIX_REVIEWER`.
Claude runs with a read-only token and its commits leave the job as a patch, since the
error text it reads comes from production traffic; the commands it runs don't inherit
`CLAUDE_CODE_OAUTH_TOKEN` or `NODE_AUTH_TOKEN` (`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`, which runs them in Claude Code's Bash sandbox, so the job installs bubblewrap and socat first), and a patch
that changes anything outside `src/` and `tests/` isn't pushed, since PR checks run `scripts/`,
`.storybook/` and the workflows from the branch with secrets; nor is one that changes an
`AGENTS.md` or `CLAUDE.md`, the instructions later agent runs load. At most `SENTRY_FIX_DAILY_LIMIT` (3) runs
start in 24 hours; the rest, including issues filed beyond the day's room, wait labeled
`claude queued`. Intake reads Sentry a page at a time (up to 8) past errors already filed or
kept out, so recurring ones don't crowd out new ones. Adding the `fix with claude` label
to any issue starts a run now, past the budget; `SENTRY_FIX_AUTO=false` makes that the only
way. The rules are in `scripts/sentry-fix.ts`.

The same intake queues the team's own bugs (`eligibleIssue`): open issues of type Bug
(`ISSUE_FIX_TYPES`, comma-separated), written by someone with access to the repository
(anyone can file an issue on a public repo, and its text is Claude's instructions), with no
assignee, none of `HOLD_LABELS` (blocked, discussion, question, waiting on design, security,
wontfix and the like), and no earlier Claude attempt. They share the daily budget and the
safeguards above. Assigning someone keeps Claude off an issue; `ISSUE_FIX_AUTO=false`
leaves only Sentry issues and labeled ones.

## Claude review gate

PRs into `dev` need the **Review acknowledged** check (`review-ack.yml`) on
their final commit. A person gives it one of two ways: approving the PR with a
GitHub review, or replying `/reviewed` or `LGTM` (any case) after a Claude
review is on the PR:
CI's (`claude-review.yml`, which runs when a person opens a PR ready for review
or marks a draft ready, and whenever the "in review" label is added, then removes the label, so adding
it again asks for another; or a comment mentioning `@claude` asking for a review,
`claude.yml`) or one they posted with a local `/code-review --comment <pr>` (they
need write access).
Fixes pushed after a review need a new approval or reply, not a new
review. A third way needs no person: when CI's review finds no blocker or
should-fix and every file the PR changes is one `.claude/approvals.yml` lets
Claude approve (docs, tests, stories, nothing sensitive), `claude-review.yml`
records the check itself (`scripts/approval-policy.ts`, always run from dev's
copies). The policy is a subset of Claude Ship's Claude Approvals format, so
it carries over if we move to Ship; a PR a bot opened, or one that changes the
policy, always needs a person. **Never post `/reviewed` or `LGTM` (or anything starting with either),
and never submit an approving review** — not even when asked to get a PR mergeable. Both
record that a person read the change; say it's waiting on them instead.

A Dependabot PR keeps its approval when Dependabot rebases it, which it does whenever
another Dependabot PR lands first (they all change `pnpm-lock.yaml`), and goes back in the
merge queue if it was there and its checks didn't fail in it: `dependabot-approval.yml`, `scripts/dependabot-approval.ts`.
A different version, or a lockfile that adds a package the approved one didn't, needs a new
approval.
