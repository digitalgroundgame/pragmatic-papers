# The public site as a Cloudflare Worker

The public site can be built as a Cloudflare Worker with
[OpenNext](https://opennext.js.org/cloudflare). Payload's Local API reads the same
Postgres, and the admin panel, Payload's REST/GraphQL API, uploads, migrations and jobs
stay on Coolify. The point is client-side navigation: Next adds an `_rsc` value to each
navigation request that changes with the page it came from, so Cloudflare's zone cache
stores every variation separately and almost every click misses. OpenNext keys its cache
by route, so navigations from any page read the same entry. It needs Workers Paid: the
Worker is ~4.6 MiB gzipped against a 10 MiB limit (3 MiB on Free). Open issue #916
tracks turning `next/link` back on.

Nothing here changes the Coolify build: everything Worker-specific is behind
`OPENNEXT_BUILD=true`, which only `pnpm build:worker` sets.

**Production runs on it**: `pragmaticpapers.com` is served by production's Worker,
`pragmatic-papers-production` (`env.production` in `wrangler.jsonc`), behind its gateway.
Coolify's production app answers at `origin.pragmaticpapers.com`, where
the Worker sends `/admin`, `/api` and Coolify's own `/next/` routes.
`production-worker.pragmaticpapers.com` reaches the same gateway.
**Staging's Worker**, `pragmatic-papers-staging`, runs at
`staging-worker.pragmaticpapers.com` (behind its gateway) and on workers.dev, reading
staging's database through Hyperdrive, while staging itself keeps running on Coolify.
`.github/workflows/worker.yml` deploys staging's on every push to `dev` and production's on
every push to `main`; a change to a Worker's variables or secrets reaches it on its next
deploy, so run the workflow by hand on that branch to apply one sooner.
`.github/workflows/worker-build.yml` builds it on PRs that change dependencies, the
Next, OpenNext or wrangler config, or this folder, serves the build with `wrangler dev` and
fails unless a few seeded pages answer 200. It deploys nothing. While a Worker's deploy
keeps failing, `worker.yml` keeps one issue open for it ("Worker deploy failing: staging",
labelled `ci`) and closes it when a deploy passes.

## Cloudflare setup (once)

`wrangler.jsonc` declares the Worker and everything it binds. The deploy workflow creates
the R2 bucket and D1 database by name if they're missing. The rest is set up by hand:

0. **TLS on staging's Postgres**, which Hyperdrive requires: in Coolify, stop the
   database, turn on **SSL** (mode `require`) on its General page, and start it again.
1. **Tunnel to staging's Postgres**: in Zero Trust, Networks → Tunnels, create a tunnel
   and run its `cloudflared` connector on dev-worker (a Coolify service on the same
   network as staging's Postgres). Coolify's Cloudflared template runs it on the host
   network, where container names don't resolve (`lookup <id>: server misbehaving`):
   delete `network_mode: host` from its compose and turn on **Connect to Predefined
   Network**. Give the tunnel a public hostname with service type TCP, pointing at the
   Postgres container's port 5432 (the host in Coolify's internal Postgres URL).
   Postgres gets no public port.
2. **Hyperdrive**: create a config with "Connect to private database", using the tunnel's
   hostname and the user, password and database from staging's `DATABASE_URI` (the
   database is `pragmatic_papers`, with an underscore; the same server also has an empty
   `pragmatic-papers`). Cloudflare creates the Access application and service token. Its
   ID is in `wrangler.jsonc`.
3. **API token** with Workers Scripts, Workers R2 Storage, D1 and Hyperdrive, all Edit:
   the repo secret `CLOUDFLARE_WORKERS_TOKEN`. `CLOUDFLARE_ACCOUNT_ID` is shared with the
   Storybook deploy.
4. **Hostname** `staging-worker.pragmaticpapers.com`, on the gateway: Workers & Pages →
   `pragmatic-papers-staging-gateway` → Settings → Domains & Routes → Add → Route
   `staging-worker.pragmaticpapers.com/*` on zone `pragmaticpapers.com` (the `/*` matters,
   or only the home page matches), over a proxied DNS record for the hostname. Add Domain
   found no zone for staging; production's gateway took a Custom Domain, which creates the
   DNS record and certificate itself. Neither is in `wrangler.jsonc`, which would need the
   deploy token to have zone permissions.
5. **Repo secret** `STAGING_PAYLOAD_SECRET` (staging's `PAYLOAD_SECRET`), and **variables**
   `WORKER_STAGING_URL` (`https://staging-worker.pragmaticpapers.com`) and
   `SHOWCASE_STAGING_URL` (staging's Coolify URL, which the Worker sends `/admin` and
   `/api` to; the deploy passes it as `ORIGIN_URL`). Payload trusts only `SERVER_URL`'s host,
   so staging's admin can't save from the Worker's hostname: `ADMIN_AT_ORIGIN` in
   `wrangler.jsonc` redirects `/admin` there to staging's own. `/admin/login` still answers on
   the Worker: sign in there, then open a public page, to try its admin bar and draft preview.
6. **Coolify staging**: the runtime variable `WORKER_URL` (the same URL).
   With it, every save that purges Cloudflare's edge clears the Worker's cache first,
   through `/next/revalidate-all` with staging's `PAYLOAD_SECRET`
   (`src/hooks/purgeEdgeCache.ts`). Without it, an edit to an article or volume shows on
   the Worker when its `revalidate` time (an hour) passes or the next deploy.

7. **Sentry**: the repo secret `SENTRY_DSN`, the DSN Coolify's apps have. The deploy gives
   it to the Worker as a secret, with `BUILD_ENV` and the commit as `SENTRY_RELEASE`;
   without it the Worker reports nothing.

Until all of them are set, the workflow skips itself.

### Production

The same steps, for production's database and hostname:

1. **Hyperdrive** on production's Supabase database, as a public database (no tunnel:
   Supabase is public), with Supabase's Direct connection string
   (`db.<project-ref>.supabase.co:5432`), not a `pooler.supabase.com` one: Cloudflare's
   Supabase guide for Hyperdrive says so, since Hyperdrive pools connections itself. It's
   `pragmatic-papers-production`, in `env.production` in `wrangler.jsonc`. Direct
   connections don't count against the pooler's pool size but against the database's own
   limit (Micro: 60, of which the pooler may hold 40), and a new config's limit is 60
   already. So set its **Maximum connections** (the config's Settings, Origin connection
   limit) to 10, and lower it if the pooler's size is raised. Staging's is 10 too.
2. **Repo secrets** `PRODUCTION_PAYLOAD_SECRET` and `PRODUCTION_PREVIEW_SECRET`
   (production's `PAYLOAD_SECRET` and `PREVIEW_SECRET`) and
   **variables** `PRODUCTION_ORIGIN_URL` (production's Coolify URL),
   `WORKER_PRODUCTION_URL` (the Worker's URL: `https://pragmaticpapers.com`),
   and `PRODUCTION_SUPABASE_URL` and `PRODUCTION_S3_BUCKET` (production's `SUPABASE_URL` and
   `S3_BUCKET`, which media links are built from; the Worker never uploads, so it has no S3
   credentials). Optional: `PRODUCTION_GOOGLE_ANALYTICS_ID` and
   `PRODUCTION_TURNSTILE_SITE_KEY` (production's `GOOGLE_ANALYTICS_ID` and
   `TURNSTILE_SITE_KEY`); unset, pages render without analytics or the signup form's
   challenge. Turnstile's widget only loads on the hostnames its Hostname management lists;
   a root domain there covers its subdomains.
3. **Coolify production**: `WORKER_URL` (`https://pragmaticpapers.com`), as for staging.
4. **The hostname**:
   - Coolify's production app has a hostname of its own, `origin.pragmaticpapers.com` (its
     own proxied A record), beside `pragmaticpapers.com`, and `PRODUCTION_ORIGIN_URL` is set
     to it. The Worker sends the admin panel, the API and Coolify's own `/next/` routes there
     (`ORIGIN_ROUTES` in `origin.ts`), so `start.sh`'s `/next/purge-edge` and the deploy
     records' `/next/version` still reach Coolify. People use the admin at
     `pragmaticpapers.com/admin`: Payload trusts only `SERVER_URL`'s host, so
     `origin.pragmaticpapers.com/admin` signs nobody in;
   - `pragmaticpapers.com` is on the gateway, `pragmatic-papers-production-gateway`, as the
     Route `pragmaticpapers.com/*` (Settings, Domains & Routes; the `/*` matters, or only the
     home page matches). A Custom Domain can't take a hostname that has an A record; the
     Route keeps that record, which must stay proxied. Never add a Route for
     `*.pragmaticpapers.com/*`: it would catch `origin.` and loop.
     `www.pragmaticpapers.com` stays off the Worker, with its record proxied: the zone's
     www-to-apex redirect (`cloudflare/rulesets/`) answers it before any Worker or origin;
   - the zone's Cache Rules (`cloudflare/rulesets/`) no longer apply to the site's pages,
     which Workers Cache holds instead (`edgeCache.ts`). Deleting the Route puts
     `pragmaticpapers.com` back on Coolify; set Coolify's `WORKER_URL` and the variable
     `WORKER_PRODUCTION_URL` back to `https://production-worker.pragmaticpapers.com` with it,
     or editors' saves and the Worker's deploy send `/next/revalidate-all` to Coolify itself.

## Each deploy

Described for staging's Worker; production's runs the same steps against production's
Coolify app (`PRODUCTION_ORIGIN_URL`) and database.

1. Builds against a throwaway, migrated Postgres (`pnpm build:worker`), so nothing reaches
   staging's database while building.
2. Waits until staging's Coolify app reports, at `/next/migrations`, that its database has
   run the newest migration in the commit. Coolify migrates while it builds the same push,
   so this keeps the new Worker off the old schema. A push without a migration passes at
   once. The other way round stays open: while Coolify migrates, the Worker still serving
   the previous commit meets the new schema, as Coolify's own old container does. A
   migration that drops or renames a column breaks both for that window, so split it:
   add the new column in one release and drop the old one in the next.
3. `opennextjs-cloudflare deploy` uploads the prerendered pages to R2, creates D1's table,
   and runs `wrangler deploy` with `SERVER_URL`, `ORIGIN_URL`, `SENTRY_RELEASE` and the
   secrets (`PAYLOAD_SECRET`, `SENTRY_DSN`, `PREVIEW_SECRET`). The admin's live preview
   starts at `/next/preview`, which the Worker answers on a hostname it serves, so without
   `PREVIEW_SECRET` (repo secret `PRODUCTION_PREVIEW_SECRET` or `STAGING_PREVIEW_SECRET`,
   equal to the Coolify app's) every preview there is refused.
4. `POST /next/revalidate-all` throws away the build's pages (it built from an empty
   database), so each renders from staging's data on its next request. The version before can
   still answer for a few seconds after a deploy, and would throw away its own build's pages
   instead, so `scripts/revalidate-worker.ts` repeats it until the new build answers.
5. `POST /next/warm-worker` on staging requests the most-read pages through the Worker's
   URL, so the first readers find them cached. Staging, not the Worker, warms it: it can
   look up the newest volume, and it does the same after every save that clears the
   Worker's cache.

## Build and run it locally

```sh
# A database with the schema, seeded (e.g. pnpm dev:db-seed). The Worker reaches it as
# its Hyperdrive binding, so wrangler needs it under this name too.
export DATABASE_URI=… CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=…
PAYLOAD_SECRET=… SERVER_URL=http://localhost:8787 USE_LOCAL_STORAGE=true pnpm build:worker
pnpm exec opennextjs-cloudflare populateCache local   # the build's pages into local R2, and D1's table
pnpm start:worker --var PAYLOAD_SECRET:… --var SERVER_URL:http://localhost:8787 --var ORIGIN_URL:<a Coolify URL>
pnpm exec wrangler deploy --dry-run --outdir .wrangler/dry-run   # gzipped size; uploads nothing
```

The build takes several minutes and prerenders against the database, like `pnpm build`.
`wrangler dev` simulates R2, D1 and Durable Objects locally. Without `ORIGIN_URL`,
`/admin`, `/api`, media and link preview cards 404.
`scripts/bench-cache.sh <origin> <path>` times full pages and navigations against any
deployment.

## How it works

| Piece                                  | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/build-worker.mjs`             | Builds with webpack (Turbopack copies the Payload config into every route group: 2.4×, ~20 MiB) and without what only Coolify serves (`src/app/(payload)` and the `next/og` card routes), which it moves aside and puts back                                                                                                                                                                                                                                                                        |
| `withCloudflare.ts`                    | The Next config for the Worker: stubs, `pg` handling and traces, applied by `next.config.ts` when `OPENNEXT_BUILD=true`. Unit-tested in `__tests__/`                                                                                                                                                                                                                                                                                                                                                |
| `worker.mjs`, `origin.ts`              | The Worker's entry: OpenNext's handler, behind one that sends `/admin`, `/api`, the admin's `/_next/static` files and `next/og` link cards to `ORIGIN_URL`, reads media for next/image from there too, and points Payload at Hyperdrive. Unit-tested                                                                                                                                                                                                                                                |
| `open-next.config.ts`                  | OpenNext's caches: pages in R2 keyed by route, a Durable Object queue that re-renders pages past their `revalidate` time, and D1 for `revalidatePath` / `revalidateTag`                                                                                                                                                                                                                                                                                                                             |
| `stubs/unavailable.ts`                 | Stands in for `sharp` and `@google-analytics/data` (~17 MB with its gRPC stack), which only Coolify's code paths call, and in the server code only for `undici` (Payload's upload-from-URL) and `lottie-react` (the logo animates only after hydration). Calling one in the Worker throws                                                                                                                                                                                                           |
| `stubs/sentry.ts`                      | Stands in for `@sentry/nextjs` in the server code. The Worker has no `SENTRY_DSN`, so it reported nothing, and its Node SDK and OpenTelemetry were ~1.8 MiB gzipped of what every new isolate loads. The browser's SDK is kept                                                                                                                                                                                                                                                                      |
| `_headers`                             | Copied into `.open-next/assets` by the build: hashed `/_next/static` files are cached for a year, where Workers Static Assets would send `max-age=0, must-revalidate`                                                                                                                                                                                                                                                                                                                               |
| `edgeCache.ts`, `CachedSite`           | Workers Cache, on the `CachedSite` entrypoint (`exports` in `wrangler.jsonc`). The default entrypoint is a gateway that sends it anonymous pages, images and navigations (RSC, keyed by the URL with `_rsc` and Next's `Vary`): logins, drafts, `Authorization`, Server Actions and revalidations skip it. Only a 2xx or 3xx with caching headers is kept, tagged with its path (and `shared` for listings); `/next/revalidate-all` purges the paths it names, or all of it                         |
| `gateway.ts`, `gateway.wrangler.jsonc` | A Worker of its own (`pragmatic-papers-<env>-gateway`, about 3 KB) that makes the same choice in front of the site, over service bindings to its two entrypoints, so a page the edge cache holds is answered without a new isolate loading the site's 22 MB. It serves the site's assets too, and adds a `gateway` entry to `Server-Timing` that says whether its isolate was cold. Deployed after the site; every hostname points at it (`pragmaticpapers.com`, production-worker, staging-worker) |
| `withImageCaching` in `origin.ts`      | Gives `/_next/image` responses the `Cache-Control` Next's optimizer sends on Coolify. OpenNext sets one only on images it can call immutable, which Payload's media never are                                                                                                                                                                                                                                                                                                                       |
| `sharp.ts`                             | Payload's `sharp`, imported from here because Next keeps `sharp` external however it's aliased; the Worker build swaps this module instead                                                                                                                                                                                                                                                                                                                                                          |
| `pg` external, `pg-cloudflare` traced  | Bundled by webpack, `pg` would get `pg-cloudflare`'s empty Node build. Left external, OpenNext's esbuild bundles it with the `workerd` condition                                                                                                                                                                                                                                                                                                                                                    |
| `maxUses: 1` in `payload.config.ts`    | A Worker can't reuse a socket opened during another request; without it every request after the first hangs. Applies only when running in a Worker                                                                                                                                                                                                                                                                                                                                                  |

## Measured

- **Size** (`wrangler deploy --dry-run`, or `Total Upload` in a deploy's log, which counts
  in KiB): 5,445 KiB gzipped with the whip count link card, ~4,660 KiB without it: `next/og`
  brings resvg's and yoga's WebAssembly, its JS and a font (~790 KiB), so the build leaves
  `next/og` routes to Coolify and OpenNext drops the library. `@sentry/cloudflare` is ~0.45
  MiB. Stubbing the
  server's Sentry SDK took it from 8.38 to 6.61 MiB, and passing the feed's server action
  down from its pages to 4.43 MiB: imported by a client component, an action is compiled
  in a layer of its own, with a second copy of everything it reaches, Payload's config
  included. Keep server actions out of client imports. With Turbopack it was 17.4–24.4
  MiB; with webpack but keeping `(payload)`, 10.5 MiB. If it needs to shrink, the next
  cuts are the newsletter's email stack (react-email, Tailwind, `css-tree`: ~3.9 MB raw),
  the seed endpoint and `prompts`, and the `email-preview` and `next/seed` routes.
- **Cold isolate** (`wrangler dev`): the first request that reaches Next's server takes
  ~1.5 s (2.1 s before the two cuts above), mostly compiling webpack's runtime and
  Payload's chunk. Later requests take 70–100 ms. Pages already in R2 skip it: OpenNext's
  cache interceptor answers them before Next loads.
- **Cache** (`wrangler dev`, seeded Postgres): articles and volumes, which prerender
  with `revalidate = 3600`, come from R2 in 20–40 ms, for full pages and navigations
  alike, and a navigation with a different `_rsc` value reads the same entry. `/` and
  the other dynamic pages render each time (90–280 ms warm); a cold isolate's first
  request pays Payload's init (~1.4 s locally).
- **Coolify behind Cloudflare's zone cache**: a
  navigation that missed waited ~500 ms; a full page from Cloudflare's cache took ~65 ms.

## Serving production

In place:

- **Error reporting**: both entrypoints run inside `@sentry/cloudflare`'s `withSentry`
  (`sentry.ts`), errors only, tagged `runtime: worker`. The server code's
  `@sentry/nextjs` calls (`onRequestError`, Payload's plugin, `sentrySdk.ts`) reach it
  through `stubs/sentry.ts`, and the browser SDK reads its DSN from the page as on
  Coolify.
- **Production's Worker** and its deploy, and Coolify's `/next/` routes passed through.
- **Navigations from the edge cache.** The zone's Cache Rules don't apply to a Worker,
  so its edge cache is [Workers Cache](https://developers.cloudflare.com/workers/cache/)
  (`edgeCache.ts`). Next hashes what a navigation's answer depends on (the router's state,
  `Next-Url`, the prefetch headers) into `_rsc`, redirects when they don't match, and names
  them in `Vary`. The zone cache ignored `Vary`; Workers Cache honours it, so navigations are
  cached by their whole URL as Next intends: readers on the same page tapping the same link
  share an entry, and a tap from a page few readers start on misses. Only a 200 that still
  varies on the router's state is kept. With caching on, every request is billed as a Worker
  request, static files included, and a request the gateway hands to `CachedSite` counts
  twice.

Known limits:

- **Cold isolates.** On staging-worker (2026-10-16), pages whose `revalidate` time had
  passed waited 2.9–4.2 s, and 1 in 20 cache hits took 1.3–1.8 s instead of ~95 ms.
  Coolify behind the zone cache answers its hits in ~65 ms, and its worst ~0.8 s. A cold
  miss spends about half its CPU loading the app's modules, the root layout reaching the
  whole Payload config, with no single module above ~100 ms, so the lever there is fewer
  misses. A hit never runs Next, so a slow one is either a new isolate loading the 22 MB
  script or the upper cache tier; the gateway Worker takes the first away, and its
  `Server-Timing` tells the two apart. Every hostname points at a gateway.
- **Skew protection** (`skewProtection` in `open-next.config.ts`, experimental) would send a
  tab opened before a deploy to the version that built its page, which also avoids Next's
  "router state header could not be parsed" error on stale tabs. It reaches that version
  through its Version URL, and Cloudflare generates none for a Worker that implements a
  Durable Object, as this one does (`DOQueueHandler`, OpenNext's revalidation queue). It
  needs the queue in a Worker of its own, bound by `script_name`, or a queue that isn't a
  Durable Object. Not planned: nothing on the site fails to survive a reload.
