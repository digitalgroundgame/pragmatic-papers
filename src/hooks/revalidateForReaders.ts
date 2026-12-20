import type { Payload } from "payload"

import { revalidatePath, revalidateTag } from "next/cache"

import { purgeEdgeCache } from "./purgeEdgeCache"

type Logger = Payload["logger"]

/** The home page's path: it can list anything a `shared` save changes. */
const HOME = "/"

/**
 * The later pages of a Pages document's lists (`/volumes/page/2`, `/topics/page/2`), as route
 * patterns: `revalidatePath(route, "page")` takes the route as its file is, group included.
 */
export const PAGE_LISTING_ROUTES = [
  "/(frontend)/[slug]/page/[page]",
  "/(frontend)/topics/page/[page]",
] as const

/**
 * Every prerendered route that lists articles, volumes, topics or contributors, bar the home
 * page. A `shared` save can change any page of any of them, and can't name them one by one.
 */
export const LISTING_ROUTES = [
  "/(frontend)/[slug]",
  "/(frontend)/topics",
  "/(frontend)/topics/[slug]",
  "/(frontend)/topics/[slug]/page/[page]",
  "/(frontend)/contributors",
  "/(frontend)/contributors/page/[page]",
  "/(frontend)/contributors/[slug]",
  "/(frontend)/contributors/[slug]/page/[page]",
  ...PAGE_LISTING_ROUTES,
] as const

/** Whether a path the Worker is told to revalidate is a route pattern rather than a page's path. */
export const isRoutePattern = (path: string): boolean => path.startsWith("/(")

/** Revalidate a page's path, or every page of a route pattern. */
export function revalidateNextPath(path: string): void {
  if (isRoutePattern(path)) revalidatePath(path, "page")
  else revalidatePath(path)
}

export interface ReadersRevalidation {
  /** Paths to revalidate in Next's cache and purge from the edge. */
  paths?: readonly (string | null | undefined)[]
  /** Route patterns whose every page to revalidate in Next's cache, as `LISTING_ROUTES` are. */
  routes?: readonly string[]
  /** `revalidateTag` tags, revalidated with the `max` profile. */
  tags?: readonly string[]
  /**
   * Paths to purge from the edge only: pages that render per request (interactives, docs), so
   * Next holds no copy of them to revalidate.
   */
  purgeOnly?: readonly (string | null | undefined)[]
  /**
   * Also purge every page that lists articles, volumes or contributors on the Worker. With
   * `paths`, also revalidate those pages in Next's cache: the home page and `LISTING_ROUTES`.
   */
  shared?: boolean
}

/**
 * Revalidate what a save changed for readers, here and on the Worker: each path and tag in
 * Next's cache, then the same paths (and `purgeOnly`) from the edge, telling the Worker to
 * revalidate exactly those paths and tags in its own Next cache. A hook for content readers
 * see calls this once per document it changed, after deciding what changed
 * (`readersChange`), and only when `context.disableRevalidate` is unset.
 */
export function revalidateForReaders(
  logger: Logger,
  reason: string,
  { paths = [], routes = [], tags = [], purgeOnly = [], shared = false }: ReadersRevalidation,
): void {
  const named = paths.filter((path): path is string => !!path)
  // A save that changed a page readers see (an article, a volume, a contributor) can change
  // what home lists. One that named none (a topic just created, media nothing shows) can't,
  // and may run outside a request, where revalidatePath throws.
  const listings = shared && named.length
  if (listings && !named.includes(HOME)) named.push(HOME)
  const patterns = [...new Set([...routes, ...(listings ? LISTING_ROUTES : [])])]
  for (const path of [...named, ...patterns]) {
    logger.info(`Revalidating ${path} (${reason})`)
    revalidateNextPath(path)
  }
  for (const tag of tags) revalidateTag(tag, "max")
  purgeEdgeCache(logger, reason, {
    paths: [...named, ...purgeOnly],
    shared,
    revalidated: { paths: [...named, ...patterns], tags },
  })
}
