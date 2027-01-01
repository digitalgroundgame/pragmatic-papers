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

A page slow in `pnpm dev` instead? Next records each request's timeline (compile, data, render):
open **Request Insights** in its overlay, or run
`pnpm exec next experimental-request-insights list`, then `get <id>` for one request.

## Showcase

- `pnpm showcase <pr-number | staging | url> (<slug...> | --all) [--draft]` — push feature articles from the catalog in `src/endpoints/seed/showcase.ts` to a live site through its REST API, as `SHOWCASE_EMAIL` / `SHOWCASE_PASSWORD` (an account with an author role). A PR number means its `pr-<n>.pragmaticpapers.com` preview; `staging` means `SHOWCASE_STAGING_URL`, and pushes drafts. Only adds articles whose slug is missing (for one that's there, an entry's `ensure` recreates what it links to if that's gone); deletes nothing. A PR with the `showcase` label or a `Showcase: <slug...>` line in its description (the workflow keeps the two in sync; the label alone inserts a line naming the articles the PR adds to the catalog) gets them pushed to its preview after every deploy by `.github/workflows/showcase.yml`, which then turns that line into links to them, titled, at the top of the description, and can also be run by hand for a PR (the articles join that line, which opts the PR in) or staging. Nothing is pushed by default: when a PR adds a seeded article to that catalog, opt it in by adding the `showcase` label or putting `Showcase: <slug>` in its description

## Seeding from the terminal

- `pnpm dev:db-seed` — bring Postgres up, seed it from the terminal, and stop it again. Runs the same `seed()` as the admin dashboard's "Seed your database" button, so it first deletes **every** article, volume, page, media file, topic, map asset, interactive, form, form submission, comment and scheduled publish (not just seeded ones), the seed users, and the recommendation rankings, then loads the help docs in `src/docs/`, published. `SEED_PRESET` picks what it makes (`src/endpoints/seed/presets.ts`): `full` (the default) has every example and switch on, `stable` the same content with every beta switch off, and `fresh` only what a deploy seeds on a new site plus the seed accounts. Drizzle push builds the schema on an empty database, so it works straight after `dev:db-nuke`. It refuses to run unless `DATABASE_URI` points at localhost and `USE_LOCAL_STORAGE=true` (override with `SEED_ALLOW_REMOTE=true`), and exits 1 if you decline Drizzle's data-loss prompt. Stop `pnpm dev` first: this command stops the Postgres container it shares.

## Coverage report

- `pnpm test:unit:coverage` — run unit tests with V8 coverage report (outputs `coverage/coverage-summary.json` and `coverage/coverage-final.json`). CI's coverage report adds the stories' and integration tests' coverage: both Unit tests halves, both Integration tests halves and the Storybook job each upload a `coverage-final.json`, and the Coverage job's `scripts/merge-coverage.ts` adds the others' hits onto the unit run's map: by start line where both maps split a line the same way, otherwise by the innermost span of the other run that holds the entry (the transforms disagree on columns, and Node's map of a compiled component splits it into more pieces than Chromium's, so istanbul's own merge would count entries twice). A push the merge queue already tested reuses the queue run's integration coverage

## Published Storybook

- **Published**: CI's "Deploy Storybook" job uploads the tested build to the
  `pragmatic-papers-storybook` Cloudflare Worker (`.storybook/wrangler.jsonc`):
  `dev` at `pragmatic-papers-storybook.digital-ground-game.workers.dev`, and each PR at a
  `pr-<number>-` preview URL, which `scripts/storybook-pr.ts` records as a "Storybook"
  GitHub Deployment (in the PR's deployments, beside the site's Preview). When the PR changes
  components, it also links each one at the top of the PR description (under the showcase links and the links line),
  matched through the build's `index.json` by story file, `component` file or folder. `/storybook` on staging and on a
  PR's site preview redirects to its Storybook (404 on production). Needs the `CLOUDFLARE_API_TOKEN`
  (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID` repo secrets; without them it skips.
- **Report a bug**: the toolbar button on every page (`.storybook/manager.tsx`,
  `src/stories/reportBug.ts`) opens GitHub's bug form with a link that reopens the page with the
  same controls, the width it was seen at and the commit it was built from (`STORYBOOK_COMMIT`,
  set by CI's build). It fills the form's fields by their ids in `.github/ISSUE_TEMPLATE/bug.yml`.
