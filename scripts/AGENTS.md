# CI scripts

## PR description links

CI keeps the top of a PR's description up to date, under any `Closes #N` lines:
the showcase links (`scripts/showcase-pr.ts`), then one line of links, then the
Storybook links (`scripts/storybook-pr.ts`). The line holds the live preview,
and the PR analytics comment ("Coverage"); each job sets its own link with `setPrLink`, and the Preview link is
left out while showcase links point at the same site. Each block sits between
`<!-- name -->` markers, and every job edits the description through
`scripts/pr-description.ts`: `withBlock` places a block, and `editPrBody`
reads the description back after writing and writes again when another job's
edit replaced it (GitHub has no conditional write). Scripts call GitHub through
Octokit. A job that installs nothing runs its script with `actions/github-script`,
which hands it a signed-in Octokit on Node 24: the step imports the script
(``await import(`${process.env.GITHUB_WORKSPACE}/scripts/<name>.ts`)``) and calls its
`run({ github, args })`, so the script imports Octokit's types only (`import type`), and
other scripts as `./<name>.ts`, which the workflow's sparse checkout lists. Run under
plain Node, the same script makes its own Octokit from `@octokit/rest` and `GITHUB_TOKEN`.
`tests/scripts/workflow-scripts.test.ts` fails when a sparse checkout leaves out a file a
script imports, or a script github-script runs imports a package at runtime.
`.github/pull_request_template.md` lists the blocks above Context,
Screenshots and Test Plan.

## PR screenshots

`.github/workflows/screenshots.yml` posts screenshots of the pages a PR's description names on
its `Screenshots:` line. It runs after "Playwright Tests" finishes (whose job deploys the
preview), when pr-events.yml sees the line edited, or when dispatched with a PR number; each
run comes from the default branch and shoots the deployed preview, so no job runs the PR's
code. `scripts/screenshots-pr.ts resolve` reads the PR and outputs the pages and the URL of
the head commit's live Preview Deployment (or skips), `scripts/screenshots.ts` takes the
pictures in the Playwright image and writes `screenshots/comment.md`, and
`scripts/screenshots-pr.ts post` uploads each image as a PR attachment and replaces the last
comment (found by its `<!-- screenshots -->` marker). Attachments load anywhere the PR does,
the GitHub mobile app included.

Two identities: GitHub's attachment upload (`uploads.github.com/user-attachments/assets`, the
request `gh pr comment --attach` makes) refuses `GITHUB_TOKEN` and GitHub App tokens, so the
images go up with the `SCREENSHOTS_TOKEN` secret, a person's token with write access to this
repo. The comment goes up as the deployment bot (`RELEASE_APP_ID` / `RELEASE_APP_PRIVATE_KEY`),
so it doesn't carry that person's name; without the App, `SCREENSHOTS_TOKEN` posts it. Without
`SCREENSHOTS_TOKEN` the run passes, posts nothing, and leaves the images in its artifacts.
Pages behind sign-in (the admin) aren't covered.

## Page speed

The "Page speed" job in `playwright.yml` measures the image the PR deploys two ways,
and each compares it with the last run on `dev` in a dropdown under the coverage report, in the one
PR analytics comment CI keeps on a PR. A dropdown starts open when it flags
something. A new report joins that comment by registering a section in
`PR_REPORT_SECTIONS` (`scripts/pr-report.ts`) and posting it with
`postPrReportSection()`, rather than posting a comment of its own:

- **Bundle size** (`scripts/bundle-size.ts`, the job's first part) reads the image's build manifests and
  adds up the gzipped JavaScript and CSS each public page loads before it's
  interactive (Next 16 no longer prints "First Load JS"). Pages are expected to
  grow over time, so there are no fixed budgets: a route whose JavaScript grew by
  more than 10 kB against dev is flagged in the comment and with a warning on the
  PR's checks. It **only warns**; `pnpm analyze` shows which import brought the
  growth in.
- **Lighthouse** (`scripts/lighthouse.ts`, run even when bundle size fails) runs on a PR when
  the `in review` label is added (six minutes on every push otherwise; the Claude review takes
  the label off when it finishes), and on every push to `dev`. It seeds the E2E database, starts the PR's image and audits each page 5 times, comparing with the results the last
  push to `dev` uploaded. The CPU slowdown is calibrated to the runner's benchmark
  score, and Chrome can't reach any host but localhost. Dev's results come from
  another runner, so a metric is flagged only when every PR run is worse than
  every dev run by a wide margin (`THRESHOLDS`). It **only warns**: the HTML
  reports are in the `lighthouse-results` artifact. A page added to the seed can
  be audited by adding it to `PAGES`.
