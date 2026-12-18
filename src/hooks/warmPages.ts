import type { Payload } from "payload"

import { docPath } from "@/utilities/routes"
import { absoluteURL } from "@/utilities/getURL"

type Logger = Pick<Payload["logger"], "info" | "warn">

/** The section indexes, feeds and sitemap index readers and crawlers ask for most. */
export const WARM_PATHS = [
  "/",
  "/articles",
  "/volumes",
  "/contributors",
  "/topics",
  "/articles/feed.xml",
  "/volumes/feed.xml",
  "/sitemap_index.xml",
]

/** The newest articles warmed, beyond the newest volume's: the ones readers most often open first. */
export const NEWEST_ARTICLES = 24
/** At most this many pages, so a large volume can't turn a deploy into a crawl. */
export const MAX_WARM_PAGES = 60
/** Pages requested at once: enough to finish quickly, few enough not to load the origin. */
const CONCURRENCY = 4
/** A page that takes longer than this is left for its first reader. */
const TIMEOUT_MS = 20_000
/** Cloudflare's purge reaches every data center within seconds; warming sooner is undone. */
export const PURGE_SETTLE_MS = 5_000

/** The newest published volume's page and its articles', after `WARM_PATHS`. */
async function newestVolumePaths(payload: Pick<Payload, "find">): Promise<string[]> {
  const { docs } = await payload.find({
    collection: "volumes",
    where: { _status: { equals: "published" } },
    sort: "-publishedAt",
    limit: 1,
    depth: 1,
    overrideAccess: false,
    select: { slug: true, articles: true },
    // Only what a path needs from each article, not its content.
    populate: { articles: { slug: true, _status: true } },
  })
  const volume = docs[0]
  if (!volume?.slug) return []
  const articles = (volume.articles ?? []).flatMap((article) =>
    typeof article === "object" && article?.slug && article._status === "published"
      ? [docPath("articles", article.slug)]
      : [],
  )
  return [docPath("volumes", volume.slug), ...articles]
}

/** The newest published articles' pages, which readers open from the home page. */
async function newestArticlePaths(payload: Pick<Payload, "find">): Promise<string[]> {
  const { docs } = await payload.find({
    collection: "articles",
    where: { _status: { equals: "published" } },
    sort: "-publishedAt",
    limit: NEWEST_ARTICLES,
    depth: 0,
    overrideAccess: false,
    select: { slug: true },
  })
  return docs.flatMap((article) => (article.slug ? [docPath("articles", article.slug)] : []))
}

/** The paths from `lookup`, or none (logged) when it fails. */
async function lookUp(
  payload: Pick<Payload, "find"> & { logger: Logger },
  what: string,
  lookup: (payload: Pick<Payload, "find">) => Promise<string[]>,
): Promise<string[]> {
  try {
    return await lookup(payload)
  } catch (err) {
    payload.logger.warn(
      `Couldn't look up ${what} to warm: ${err instanceof Error ? err.message : String(err)}`,
    )
    return []
  }
}

async function warm(url: string, fetchImpl: typeof fetch): Promise<boolean> {
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    // Read the body: the origin renders while it streams, and the edge stores it at the end.
    await response.arrayBuffer()
    return response.ok
  } catch {
    return false
  }
}

export interface WarmOptions {
  fetchImpl?: typeof fetch
  /** Where to request the pages: the site's public URL unless given (the Worker's, say). */
  baseURL?: string
  /** Ends the log line: "Warmed 12 pages after the deploy". */
  occasion?: string
}

/**
 * Request the most-read pages (the section indexes, the newest volume and the newest articles)
 * through the site's public URL (or `baseURL`), so the origin renders them and Cloudflare's edge
 * stores them before readers arrive. A deploy empties both
 * caches (`/next/revalidate-all`, then the edge purge), and the first reader of each page would
 * otherwise wait for its render, along with everyone who arrived with them.
 *
 * Never throws: a page that fails is logged and left for its first reader.
 */
export async function warmPages(
  payload: Pick<Payload, "find"> & { logger: Logger },
  { fetchImpl = fetch, baseURL, occasion = "after the deploy" }: WarmOptions = {},
): Promise<void> {
  const [volumePaths, articlePaths] = await Promise.all([
    lookUp(payload, "the newest volume", newestVolumePaths),
    lookUp(payload, "the newest articles", newestArticlePaths),
  ])
  const urls = [...new Set([...WARM_PATHS, ...volumePaths, ...articlePaths])]
    .slice(0, MAX_WARM_PAGES)
    .map((path) => (baseURL ? new URL(path, baseURL).href : absoluteURL(path)))

  const failed: string[] = []
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < urls.length) {
      const url = urls[next++]!
      if (!(await warm(url, fetchImpl))) failed.push(url)
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker))

  if (failed.length) {
    payload.logger.warn(
      `Warmed ${urls.length - failed.length} of ${urls.length} pages ${occasion}; failed: ${failed.join(", ")}`,
    )
  } else {
    payload.logger.info(`Warmed ${urls.length} pages ${occasion}`)
  }
}
