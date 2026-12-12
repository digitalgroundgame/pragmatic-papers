import type { Article } from "@/payload-types"
import { getPayloadClient } from "@/data/payload"
import { queryVolumesForArticles } from "@/data/queries"
import { relationshipId } from "@/utilities/relationships"
import { WEEK_MS } from "@/utilities/time"
import type { FeedArticle, FeedArticleBatch } from "./types"

const PAGE_SIZE = 8

/**
 * The deepest page the feed serves: 400 articles, far past any reading
 * session. Load-more is a public server action, so this bounds the database
 * offset anyone can ask for, whatever cursor they send.
 */
export const MAX_FEED_PAGE = 50

/** How old an article with no publish date counts as, so it sorts after every dated one. */
export const UNDATED_AGE_MS = 365 * WEEK_MS

// Mulberry32 PRNG so server-side shuffles are deterministic per seed.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = items[i] as T
    items[i] = items[j] as T
    items[j] = tmp
  }
  return items
}

// Bucket-by-week, weight recent buckets higher, shuffle within. Pluggable: swap
// this body for a different ranking strategy without touching call sites.
export function rankFeed<T extends { publishedAt?: string | null }>(items: T[], seed: number): T[] {
  if (items.length <= 1) return items
  const rand = mulberry32(seed)

  const now = Date.now()
  const buckets = new Map<number, T[]>()
  for (const item of items) {
    const t = item.publishedAt ? new Date(item.publishedAt).getTime() : now - UNDATED_AGE_MS
    const bucket = Math.floor((now - t) / WEEK_MS)
    if (!buckets.has(bucket)) buckets.set(bucket, [])
    buckets.get(bucket)!.push(item)
  }

  const orderedBuckets = [...buckets.keys()].sort((a, b) => a - b)
  const out: T[] = []
  for (const key of orderedBuckets) {
    const bucketItems = buckets.get(key)!
    shuffleInPlace(bucketItems, rand)
    out.push(...bucketItems)
  }
  return out
}

/**
 * Attaches each article's volume, which the hero card shows, with one batched
 * lookup for all of them instead of a volume query per article.
 */
export async function withVolumes(articles: Article[]): Promise<FeedArticle[]> {
  const volumes = await queryVolumesForArticles(articles.map((article) => article.id))
  return articles.map((article) => {
    const volume = volumes.find((v) =>
      (v.articles ?? []).some((rel) => relationshipId(rel) === article.id),
    )
    return {
      ...article,
      volume: volume ? { id: volume.id, title: volume.title, slug: volume.slug } : null,
    }
  })
}

export async function getFeedBatch({
  cursor,
  limit = PAGE_SIZE,
  seed,
}: {
  cursor: number | null
  limit?: number
  seed?: number
}): Promise<FeedArticleBatch> {
  const payload = await getPayloadClient()
  const page = cursor ?? 1
  const res = await payload.find({
    collection: "articles",
    draft: false,
    overrideAccess: false,
    where: { _status: { equals: "published" } },
    sort: "-publishedAt",
    limit,
    page,
    depth: 2,
  })

  const items = await withVolumes(res.docs)
  const ranked = rankFeed(items, seed ?? page * 9973)

  return {
    items: ranked,
    nextCursor: res.hasNextPage && page < MAX_FEED_PAGE ? page + 1 : null,
  }
}
