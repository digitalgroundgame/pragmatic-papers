# AGENTS.md

This file provides guidance to tools like Claude Code (claude.ai/code) when working with code in this repository.

Guidance for one area lives in an `AGENTS.md` in that area's folder, with a `CLAUDE.md` beside it
that holds only `@AGENTS.md`. Keep the pair: while any `CLAUDE.md` is in the working directory or
above it, Claude Code reads only `CLAUDE.md` files, so a folder's `AGENTS.md` loads through its
`CLAUDE.md` (`tests/scripts/agent-instructions.test.ts` checks every `AGENTS.md` has one).

## Project Overview

**Pragmatic Papers** is a Next.js 16 website with Payload CMS 3 as the headless CMS. PostgreSQL database via Docker, Drizzle ORM (managed by Payload).

## Commands

### Development

- `pnpm dev` — starts everything in Docker Compose (Postgres + Next.js dev server on port 8000)
- `pnpm dev:db-nuke` — delete the Postgres volume. Use it after a Postgres major-version bump or when local data is corrupt; the next `pnpm dev` starts empty and Drizzle push re-syncs the schema
- `pnpm dev:db-fresh` — rebuild the schema by re-running every migration (`payload migrate:fresh`), the path prod uses, so it surfaces migration drift that Drizzle push masks in dev
- `pnpm dev:db-seed` — seed from the terminal. It first deletes **all** content, not just seeded content, and shares its Postgres container with `pnpm dev`, so stop that first (details in `scripts/AGENTS.md`)
- `pnpm showcase <pr-number | staging | url> (<slug...> | --all) [--draft]` — push feature articles from `src/endpoints/seed/showcase.ts` to a live site. Nothing is pushed by default: when a PR adds a seeded article to that catalog, opt it in with the `showcase` label or a `Showcase: <slug>` line in its description (details in `scripts/AGENTS.md`)

### Quality Checks

- `pnpm check` — every check a PR must pass that fits on one machine: format, lint, types, the migrations index and pending migrations, unit and script tests, and a build against a throwaway database (`scripts/check.ts`). It installs dependencies when `node_modules` is missing or stale, keeps going after a failure, and ends with what failed. `--only lint,types` and `--skip build` pick steps. Integration tests, Storybook, E2E and Lighthouse are left to CI
- `pnpm lint:ci` — ESLint with `--max-warnings 0`, as CI runs it (`pnpm lint:fix` fixes)
- `pnpm format` / `pnpm format:fix` — Prettier check/fix
- `pnpm check-types` — TypeScript type checking

### Testing

- `pnpm test` — run all tests (Vitest), stories included (they need Playwright's Chromium: `pnpm exec playwright install chromium`)
- `pnpm test:unit` — run unit tests. A `.test.tsx` gets a jsdom document; a `.test.ts` runs in plain Node, which starts faster, so one that needs `document`, `window` or `localStorage` (a hook test, say) begins with `// @vitest-environment jsdom`. A `.test.tsx` that wants plain Node begins with `// @vitest-environment ./tests/setup/node-environment.ts`, not `node`: Vitest's own node environment transforms client components differently, and coverage would list them twice (`src/__tests__/unitEnvironments.test.ts` lists the exceptions)
- `pnpm test:storybook` — run every Storybook story in headless Chromium: its `play` function, then an axe check (see [Storybook](#storybook))
- `pnpm storybook` — Storybook dev server on port 6006; `pnpm storybook:build` builds it into `storybook-static/`
- `pnpm test:integration` / `pnpm test:e2e` — run against a throwaway Postgres in Docker (`tests/AGENTS.md`). E2E asserts function only; visual changes are reviewed in Storybook and the PR's preview. CI runs E2E in the merge queue, on PRs into `main`, and on a PR into `dev` only with the `e2e` label
- `pnpm test:unit:coverage` / `pnpm test:coverage` — V8 coverage for unit tests, or for everything. How CI merges the runs into its report is in `scripts/AGENTS.md`
- `pnpm test:unit-snapshot` — regenerate snapshot baselines after intentional UI changes. It accepts every changed snapshot and stays in watch mode, so review the `.snap` diff before committing
- `pnpm bundle-size`, `pnpm analyze`, `pnpm lighthouse` — page weight and speed, described in `scripts/AGENTS.md`

### Build & Payload

- `pnpm build` — build the application
- `pnpm build:worker` / `pnpm start:worker` — build the public site as a Cloudflare Worker with OpenNext and run it in `wrangler dev`. Everything Worker-specific is behind `OPENNEXT_BUILD=true`, so `pnpm build` is unchanged; see `src/cloudflare/README.md`
- `pnpm payload generate:types` / `pnpm payload generate:importmap` — regenerate Payload's types and import map. After a merge conflict in `src/app/(payload)/admin/importMap.js`, regenerate it rather than resolving the conflict by hand
- `pnpm migrate:create "migration_name"` — create a migration; `pnpm payload migrate` runs them
- `pnpm migrate:index` — rewrite `src/migrations/index.ts` from the migration files. Two branches that each add a migration both append to it; a merge driver keeps both, and CI's Static checks run `pnpm migrate:index --check`

## Architecture

### Payload Globals

- Every global is admin-only except **Header**, which editors can save: every Header field but the ticker's hidden posts is admin-only.
- A global is fetched with `getGlobal(slug, depth)` from `@/data/globals`, which caches with `unstable_cache` under the tag `global_<slug>`, and has a `revalidate<Name>` hook that clears it.
- Beta features switch on in **Settings** (`site-settings`, see [Experiments](#experiments)); installed plugins and their switches are in **Plugins**.

### Experiments

A beta feature that should run on staging before production goes behind a
checkbox in the Settings global's `experiments` group
(`src/globals/SiteSettings/config.ts`). Each environment has its own database,
so each has its own switches; PR previews start with staging's. To add one:

1. Add an `experimentField` to the `experiments` group, `defaultValue: false`, with
   `beta: { info }` if readers will see it (a flask beside its heading says so, `BetaBadge`),
   then run `pnpm payload generate:types` and `pnpm migrate:create`.
2. Nothing to do in the seed: its "Setting switches..." step reads the group, so local dev
   turns it on (`seedSwitches` in `src/endpoints/seed/presets.ts`), and the `stable`
   preset turns it off if it has `beta`.
3. Gate **every** entry point with
   `await isExperimentEnabled("<name>")` from
   `@/globals/SiteSettings/isExperimentEnabled`: routes call `notFound()`
   (API routes return 404), links and buttons aren't rendered, sitemaps come
   back empty, and jobs skip with a log line.
   Code the Payload config imports (access rules, hooks, admin components) uses
   `experimentOn({ payload, req }, "<name>")` from
   `@/globals/SiteSettings/experimentOn` instead, because `isExperimentEnabled`'s
   `@/data` import would loop back into the config.

Saving the global clears Next's cache, so the origin answers with the new
switch on the next request, without a redeploy. Cloudflare's edge copy of
every public page is purged too, when the deployment has
`CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_PURGE_TOKEN` (see
[Edge cache](#edge-cache-cloudflare)); without them anonymous readers can
see the old answer until the edge's copy expires (10 minutes, or up to a day
served stale). When the feature graduates, delete the checkbox and the checks.

### Admin UI

Admin components (custom views, fields, widgets) look like Payload's own admin, not the public
site: build them from `@payloadcms/ui` (Table, Pill, Button, Banner, Card…), imported by deep path
(`@payloadcms/ui/elements/Table`) so tests don't load the whole barrel; hooks and providers
(`usePreferences`, `useAuth`) come from `@payloadcms/ui` itself, since a deep path gets a second
copy of the context that the admin never fills. Style what's left in a
plain `.css` file beside the component using Payload's spacing (`--base`) and theme variables. No
shadcn components or site design tokens in the admin, and no new `.scss`: Payload 4 drops SCSS and
renames the `--theme-*` variables to `--color-*`, so keep custom CSS small.

### Edge cache (Cloudflare)

Public pages are cached at Cloudflare's edge and, on production, by a Cloudflare Worker, so
revalidating Next's cache alone leaves readers with the old page.

- A hook for content readers see calls `revalidateForReaders` (`src/hooks/revalidateForReaders.ts`)
  rather than `revalidatePath`, `revalidateTag` and `purgeEdgeCache` itself, and only when
  `context.disableRevalidate` is unset.
- On a collection with drafts, a hook decides what a save changed with `readersChange`
  (`src/utilities/readersCopy.ts`, with `rememberReadersCopy` first in the collection's
  `beforeChange`), not `previousDoc`: Payload hands hooks the latest version, which is an
  autosaved draft once an editor types, so `previousDoc` makes an autosave look like an
  unpublish and hides a rename made in drafts.

How purging, the Worker's cache and deploy warm-up work is in `src/hooks/AGENTS.md`, which
loads when you work under `src/hooks/`.

### Payload Plugins

- **seoPlugin** — `generateTitle`, `generateDescription` and `generateURL` for the SEO tab each collection builds itself. A collection must also be listed in the plugin's `collections`, or its Auto-generate buttons get a 403

### Collection Conventions

- **Fields**: a new field has `Field` in its name (`buttonField`, `menuField`)
- **File structure**: `collections/<Name>/index.ts` with optional `hooks/` and `components/` subdirectories
- **Hook naming**: `revalidate*` for cache invalidation, `generate*`/`populate*` for data transformation, `pushTo*`/`check*` for side effects
- **Admin sidebar**: every collection and global sets `admin.group` to one of Content, Site, Interactives, Store, System or Help, and labels are a single word where one reads clearly (`labels`/`label`, never the slug). Groups appear in the order of their first entry in `payload.config.ts`
- **Tabs pattern**: Content + SEO tabs; SEO tab uses standard fields (`OverviewField`, `MetaTitleField`, `MetaImageField`, `MetaDescriptionField`, `PreviewField`)
- **Versions config**: `drafts.autosave: true`, `schedulePublish: true`, `maxPerDoc: 50`
- **Live preview**: `generatePreviewPath()` for `admin.livePreview.url` and `admin.preview`
- **Breadcrumbs**: a page builds its trail (`Crumb[]`, the steps after Home) from the documents it loaded and passes the same list to `<Breadcrumbs items={...} />` and `buildBreadcrumbJsonLd`. Labels are titles, never derived from slugs, and nothing reads the request. A nested collection (the nested-docs plugin) builds it with `nestedDocsTrail(doc.breadcrumbs, basePath)` from `@/components/Breadcrumbs`
- **Media references**: media used by published content can't be deleted until it's detached (the Media **References** tab). An upload field, or a rich text or `blocks` field whose blocks hold media, must be listed in `SOURCES` (`src/collections/Media/references/collectMediaReferences.ts`), and a block that holds media declares where in its descriptor's `media` (`src/blocks/AGENTS.md`), or media it uses can be deleted without warning

### Data Fetching Patterns

- Code with a request (hooks, endpoints, access functions, validation, jobs) reads Payload from `req.payload`, inside the request's transaction. Code without one (pages, layouts, route handlers, `generateMetadata`) uses `getPayloadClient` from `@/data/payload`, never `getPayload({ config })`
- Wrap data queries in `React.cache()` for per-request deduplication
- Use `unstable_cache` with cache tags for long-lived caching (globals, redirects, sitemaps)
- Sitemaps: each is a `sitemap.ts` in the folder of the section it lists (served at `/<route>/sitemap.xml`), added to `SITEMAPS` in `src/data/feeds.ts`, which `/sitemap_index.xml` and robots.txt read. Google News reads `articles/news-sitemap.xml/route.ts`, a route handler, because `sitemap.ts` can't write `news:` tags
- Always respect `draftMode()` — pass `draft` and `overrideAccess: draft` into Payload queries
- Paginated listings keep the page number in the path, never the query: page 2 of `/topics` is `/topics/page/2` (`paginatedPath`, `parsePageParam` in `@/utilities/pagination`), served by a `page/[page]/page.tsx` that re-exports the listing's own page. A page that reads `searchParams` renders per request, so only `/search` does. A new listing route also goes in `LISTING_ROUTES` (`src/hooks/revalidateForReaders.ts`), which a `shared` save revalidates by route pattern
- Next.js 16: `params` and `searchParams` are `Promise`s (must be `await`ed)
- Metadata: use `generateMeta({ doc, canonicalPath })` from `@/utilities/generateMeta`
- Static generation: implement `generateStaticParams()` with `overrideAccess: false` and `draft: false`

### Key Patterns

- **Database in dev**: Drizzle "push" mode auto-syncs schema changes — no manual migrations needed during development
- **Git hooks**: lint-staged runs ESLint and Prettier on staged files at commit; pre-push runs `check-types`
- **Menus and toggles load on first use**: the header's sheets, mega menu and mode toggles are on every page, and most readers never open them, so their `*.lazy.tsx` wrappers render through `LoadOnInteraction` (`src/components/LoadOnInteraction`). Keep the layouts' server components from importing anything that imports base-ui's dialogs or menus (`ui/sheet`, `ui/dropdown-menu`, `ui/navigation-menu`): its client code would be back in every page's first-load JavaScript. `pnpm bundle-size` shows it
- **React Compiler**: `reactCompiler` in `next.config.ts` memoizes client components and hooks, so don't write `useMemo`, `useCallback` or `memo()`. An effect that shouldn't re-run when a function changes calls it through `useEffectEvent` instead. The compiler skips a component it can't handle (most often a `try`/`finally`, or `throw` inside `try`) and runs it as written; `src/__tests__/reactCompiler.test.ts` lists the ones it skips and fails on a new one, or on hand memoization in a compiled component. Move the `try` into a plain function outside the component, as `openRegion` in `src/charts/drilldown/navigation.ts` does, or call `attempt` from `@/utilities/result`, which hands back what was thrown as a `Result`. A dynamic `import()` goes in a module-level function too. Vitest and Storybook compile client code too (`react-compiler.config.mts`). shadcn's files in `components/ui/` keep their memoization, to match upstream
- **Errors on a page**: `src/app/(frontend)/error.tsx` keeps the header and footer when a page fails to render. Wrap a client component that can crash on its own (a map, the comments) in `BlockBoundary` (`src/components/BlockBoundary`), so the rest of the page stays. It only catches errors in the browser: one on the server still answers 500 with `error.tsx`, or 200, and cached, under `<Suspense>`
- **Browser storage**: a `localStorage` or `sessionStorage` key is `pp:<feature>:<setting>` (`pp:comments:sort`). Cookie names can't hold a colon, so ours are `pp-session`, `pp-signed-in`. Declare each one where its feature declares its `privacy` (`src/plugins/AGENTS.md`), or in `src/sitePrivacy.ts`
- **Colocation**: Prefer colocating logic near where it's used. A helper only one feature uses lives with that feature; `src/utilities/` is for what several features share (see [Utilities](#utilities)).
- **Commit trailers**: don't add a `Claude-Session:` trailer (or any other link to an agent session) to commit messages. A `Co-Authored-By:` trailer is fine.
- **What a comment is for**: write one only for what the code can't say: why it is this way, a constraint it works around, a trap for the next reader. Don't restate what a name, a type, a value or the next line already says (`/** A reader's account: comments, achievements, no admin. */` above a `member` user, `// Create the article` above `payload.create`), and that holds for JSDoc on an export too. No comment beats one that repeats the code.
- **Issue and PR numbers in comments**: comments and docs describe the code as it is now; why and when it changed is what `git log` and `git blame` are for. Don't write "added in #970", "before #672" or "see #883" — the sentence should stand on its own. Two exceptions, each a pointer with an exit: an upstream bug a workaround depends on (full URL; remove the workaround when it's fixed), and an **open** issue tracking a known gap or a skipped check (say what to remove when it closes, as `knownContrastIssue` does for #998). When that issue closes, delete the comment and what it guards; never append to it.

### Utilities

`src/utilities/` is the library features and plugins depend on, so it depends on none of them.
A file there may import `@/payload-types` (types), React, Payload and Next types, framework
hooks, and other utilities; ESLint rejects anything app-specific (`@payload-config`,
collections, blocks, components, `@/data`, integrations, `next/headers`). A helper that needs
one of those belongs with its feature, or takes the value as an argument.

Reach for these before writing your own:

- URLs: `docPath(collection, slug)` and `internalDocToHref` (`routes.ts`, the one
  collection-to-path map), `getSiteURL()` / `getClientURL()` / `absoluteURL(path)`
  (`getURL.ts`), `linkHref`, `getMediaUrl`
- Dates and text: `formatLongDate`, `formatTimeAgo` (`formatDate.ts`), `truncate`,
  `formatAuthors`, `getInitials`, `toRoman`
- Narrowing: `isRecord`, `isResolved` / `relationshipId` (`relationships.ts`), `Result`
  (`result.ts`)
- Metadata and feeds: `generateMeta`, `mergeOpenGraph`, `structuredData`, `feedHTML`

### Test coverage

**Test types by code kind:**

| Code type                      | Test type                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| Pure utility functions         | Unit test in `src/**/__tests__/`                                                           |
| Blocks and components          | Storybook story next to the component (see [Storybook](#storybook))                        |
| UI/presentational components   | Snapshot test (see `src/components/ui/__tests__/button.snapshot.test.tsx` for the pattern) |
| Client components with state   | RTL interaction test (`fireEvent`; `user-event` is not installed)                          |
| Server components (async, CMS) | Integration test with mocked Payload queries                                               |
| API routes / Payload hooks     | Integration test (a Docker Postgres, see `tests/integration/`)                             |

**DOM assertions:** `@testing-library/jest-dom`'s matchers are registered globally in
`vitest.setup.ts`. Assert with them rather than by hand — they name the element and print
its markup when they fail, where a raw property read reports only `expected null to be "x"`:

| Instead of                                  | Use                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `expect(getByRole(...)).toBeTruthy()`       | `.toBeInTheDocument()` (`getBy*` already throws when missing, so `toBeTruthy` asserts nothing) |
| `expect(queryBy...).toBeNull()`             | `.not.toBeInTheDocument()`                                                                     |
| `expect(el.getAttribute("href")).toBe(url)` | `expect(el).toHaveAttribute("href", url)`                                                      |
| `expect(el.className).toContain("grid")`    | `expect(el).toHaveClass("grid")` (matches whole class tokens, not substrings)                  |
| `expect(btn.disabled).toBe(true)`           | `expect(btn).toBeDisabled()`                                                                   |
| `expect(container.firstChild).toBeNull()`   | `expect(container).toBeEmptyDOMElement()`                                                      |

Partial attribute values go through an asymmetric matcher —
`toHaveAttribute("rel", expect.stringContaining("noopener"))`.

Coverage reporting is informational only — chore/docs PRs don't need special handling.

### Testing your changes

- before pushing, run `pnpm check` (while fixing, rerun only what failed: `pnpm check --only lint,types`)
- run integration tests as needed, _skip running e2e_.
- before pushing a new test, break the line it covers and watch it fail; a test that relies on data another test made checks that data itself first.
- touched a block or component? run `pnpm test:storybook`, and add or update its story.
- does the change, or what you tell someone, depend on how Payload, Coolify, GitHub, Cloudflare or
  Sentry behaves (an option, a setting, a permission, a sampling or cache rule)? Check it with the
  **`upstream-docs`** skill or the package's source in `node_modules` first, even when the question
  comes up partway through other work. Hosted settings aren't in `node_modules`; their docs are.

### Storybook

Every block and component has a colocated `*.stories.tsx`. Each story also runs as a test
(`pnpm test:storybook`, and CI's Storybook job): it renders in Chromium, runs its `play`
function, and fails on any axe violation.

- **Fixtures** live in `src/stories/fixtures/` (docs, media, rich text, navigation). Reuse them
  rather than inlining Payload shapes. Media points at `.storybook/assets`, so no story touches
  the network.
- **Payload**: `.storybook/main.ts` swaps `@/data/payload` for
  `src/stories/mocks/payload.ts`. Seed a story in `beforeEach` with
  `mocked(getPayloadClient).mockResolvedValue(createFakePayload({ collections, globals }))`.
  Server code must reach Payload through `getPayloadClient`: a direct `getPayload({ config })`
  pulls the Payload config into the browser bundle and breaks `pnpm storybook:build`.
- **Known a11y failures**: skip only the failing rule with `skipA11yRules("rule-id")` from
  `src/stories/a11y.ts` and cite the issue tracking the fix; `knownContrastIssue` covers the
  brand colors (#998). Never turn a story's a11y test off wholesale.
- **Third-party embeds** that load a platform's script get `tags: ["!test"]`.
- **Design guide**: `src/design/` holds Storybook's "Design guide" pages (MDX): the site's
  tokens, type, spacing, layout and components as they are, and an audit of where each public
  page departs from the common layout (`pageLayouts.ts`). Its tests fail when globals.css gains
  a token the guide doesn't list, or a page's wrapper changes without its audit entry: when you
  fix a page's layout, update its entry in the same PR.
- **Published**: CI deploys the tested build to a Cloudflare Worker, `dev`'s and one per PR; `/storybook` on staging and on a PR's preview redirects to it (`scripts/AGENTS.md`).

## Area guides and skills

Each of these `AGENTS.md` files loads when you work in its folder; read it first when a task
touches the area from outside:

- `src/blocks/` — block conventions, descriptors and feed converters
- `src/plugins/` — how our plugins are shaped; `docs/` (help docs and notifications: read it
  before writing or editing a doc in `src/docs/`), `sso/`, `comments/`, `achievements/`
- `src/dashboard/` — the admin dashboard: role layouts, widgets, the classic view switch
- `src/integrations/` — connections to outside services
- `src/charts/` — the code that draws charts, for blocks and interactive pages alike: the choropleth, the
  drilldown engine, the whip count, and their pictures
- `src/interactives/` — the Interactive Map block, drilldown pages and whip counts
- `src/hooks/` — the edge cache, the Worker's cache and deploy warm-up
- `tests/` — test databases
- `scripts/` — PR description links, the coverage report, page speed, showcase, Storybook's deploy
- `.github/` — releases, the Sentry pipeline and the review gate

Skills (`.claude/skills/`) cover procedures: **`upstream-docs`** for how Payload, Lexical,
Coolify, GitHub, Cloudflare or Sentry behaves, instead of searching the web or answering from
memory (cloud sessions can't reach most documentation sites; Next.js's docs are in
`node_modules/next/dist/docs/`); **`github-issues`** for filing, labelling and board fields
(`Bug` is an issue type, not a label); **`interactive-maps`** for preparing and debugging map
SVGs; **`wiki`** for the repo wiki.

## Hosting (Coolify)

The site is hosted by Coolify in three applications: **staging** (from `dev`), **production**
(from `main`) and **preview** (one per PR). `dockerfiles/README.md` records how _our_
applications are set up and what's been verified about them; read it first.

- Production's public site runs as a Cloudflare Worker (OpenNext) in front of Coolify, which
  still serves `/admin` and `/api`; staging has one at `staging-worker.pragmaticpapers.com`.
  Setup is in `src/cloudflare/README.md`.
- Each database has one seeder: the deploy of the Coolify app that runs its migrations. The
  Worker reads the same database and sets `DEPLOY_SEED=false`, because two seeders could
  create the same content at once. Deploy-seeded content added later goes through
  `/next/revalidate-all`, so it follows the same switch.
- The zone's Cloudflare rules are version-controlled in `cloudflare/rulesets/` and applied on
  release; change them there, not in the dashboard (`cloudflare/README.md`).

## Releases

A release train cuts a candidate from `dev` each week and merges it into `main` with a
**merge commit** (never a squash: the next release would conflict). The merge queue squashes
a PR into `dev` under its title, and the train versions the release from those titles
(`!` major, `feat` minor, anything else patch), so a PR into `dev` needs a conventional-commit
title; the **PR title** check fails one that isn't. The schedule, hotfixes and `pnpm release`
are in `.github/AGENTS.md`, which loads when you work under `.github/`.

## Sentry errors and bugs to draft PRs

An hourly workflow files a GitHub issue for each recurring Sentry error, and Claude triages
it and opens a draft PR for a fix; the team's own unassigned Bug issues are queued the same
way. Assigning someone keeps Claude off an issue, and the `fix with claude` label starts a
run now. The filter (`.github/sentry-filter.json`), the budget and the safeguards are in
`.github/AGENTS.md`.

## Claude review gate

PRs into `dev` need the **Review acknowledged** check on their final commit: a person
approves the PR, or replies `/reviewed` or `LGTM` after a Claude review is on it. A push
after that needs a new approval or reply, so batch fixes into one push. **Never post
`/reviewed` or `LGTM` (or anything starting with either), and never submit an approving
review** — not even when asked to get a PR mergeable. Both record that a person read the
change; say it's waiting on them instead. When the review runs, and the docs-and-tests PRs
Claude's review can acknowledge itself (`.claude/approvals.yml`), are in `.github/AGENTS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
