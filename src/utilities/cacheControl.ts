// Cache-Control for route handlers that set their own. Public pages take theirs from
// next.config.ts instead, and its header replaces a route's own: a route using one of these
// must be left out of that rule too (`NOT_EDGE_CACHED`, or the `/api` rule's ticker exception).

/** RSS and Substack feeds: 20 minutes at the edge, then served stale for 10 while it refreshes. */
export const FEED_CACHE_CONTROL = "public, s-maxage=1200, stale-while-revalidate=600"

/**
 * An interactive's data (search index, region records): 5 minutes in the browser, an hour at
 * the edge, then up to a day stale. `src/plugins/interactives/load.ts` caches on the server to match.
 */
export const INTERACTIVE_DATA_CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"

/** The ticker: a minute everywhere, so a hidden post or a stream going live shows within it. */
export const TICKER_CACHE_CONTROL = "public, max-age=60, s-maxage=60, stale-while-revalidate=600"

/** A `next/og` link preview card: an hour in the browser, a day at the edge. */
export const OG_IMAGE_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400"
