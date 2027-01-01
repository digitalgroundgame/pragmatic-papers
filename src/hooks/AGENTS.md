# Shared hooks

## Edge cache (Cloudflare)

Public pages are cached at Cloudflare's edge (`s-maxage=600`,
`stale-while-revalidate=86400`, from `next.config.ts`). A hook for content
readers see calls `revalidateForReaders` (below). One whose save can change every page (the
header, footer, Settings) calls `purgeEdgeCache(payload.logger, "<reason>")`
(`src/hooks/purgeEdgeCache.ts`) after its own `revalidatePath` / `revalidateTag`. Either runs
only when `context.disableRevalidate` is unset. `purgeEdgeCache` purges this deployment's hostname
(production, staging and previews share a zone), batches a burst of saves into
one request, returns at once, and logs and skips when the `cloudflareCache`
connection isn't configured. When the `cloudflareWorkerCache` connection is
configured (`WORKER_URL`, on the Coolify app a Cloudflare Worker reads from), the
same flush first clears that Worker's cache through its `/next/revalidate-all`:
only the `paths` the hook passes (the ones it revalidated) and, with `shared`, every
page listing articles, volumes or contributors, or every page when it passes neither
(the Worker tags each page it keeps, `edgeCacheTags`). A hook for content readers see
calls `revalidateForReaders` (`src/hooks/revalidateForReaders.ts`) rather than
`revalidatePath`, `revalidateTag` and `purgeEdgeCache` itself: it revalidates the paths and
tags here, purges them (and any `purgeOnly` paths, for pages that render per request) from
the edge, and tells the Worker to revalidate exactly those in its own Next cache, which it
otherwise empties whole. It then requests the same most-read pages through the Worker's URL in the background
(`warmWorkerSoon`), since a Worker renders a page on a cold isolate in seconds.
A new hook for content readers see should call it too.
On a collection with drafts, a hook decides what a save changed with `readersChange`
(`src/utilities/readersCopy.ts`, with `rememberReadersCopy` first in the collection's
`beforeChange`), not `previousDoc`: Payload hands hooks the latest version, which is an
autosaved draft once an editor types, so `previousDoc` makes an autosave look like an
unpublish and hides a rename made in drafts.
A deploy purges too: `start.sh` waits until the site's public URL is answered by the
new container (`/next/purge-edge` names its `INSTANCE_ID`), so the old container can't
refill the edge with the previous release's pages, then POSTs `/next/purge-edge`, which
purges and then requests the most-read pages through the public URL (`warmPages`: the
section indexes, feeds, sitemap index, the newest volume and the newest articles) so the first readers
find them cached. A warm-up failure only logs a warning. A deploy leaves the Worker alone
(`{ worker: false }`): its own workflow empties it, then POSTs the Coolify app's
`/next/warm-worker` to warm it.
