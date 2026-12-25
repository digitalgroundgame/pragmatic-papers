import type { Page, Topic, User, Volume } from "@/payload-types"
import { draftMode } from "next/headers"
import { cache } from "react"
import { POLICY_PAGE_SLUGS } from "@/collections/Pages/policyPages"
import { getPayloadClient } from "@/data/payload"

export const queryUserBySlug = cache(async (slug: string): Promise<User | null> => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "users",
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: {
      slug: {
        equals: slug,
      },
    },
    depth: 1,
  })

  return docs[0] || null
})

export const queryTopicBySlug = cache(async (slug: string): Promise<Topic | null> => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "topics",
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: {
      slug: {
        equals: slug,
      },
    },
    depth: 0,
  })

  return docs[0] || null
})

export const queryVolumeBySlug = cache(async (slug: string) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "volumes",
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: {
      slug: {
        equals: slug,
      },
    },
    // volume -> articles -> authors -> profileImage: author images on a volume
    // page sit one level deeper than on an article page.
    depth: 3,
  })

  return docs[0] || null
})

export const queryArticleBySlug = cache(async (slug: string) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "articles",
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: { slug: { equals: slug } },
    // Load-bearing since relationships resolve natively: article -> authors ->
    // profileImage and article -> narration -> narrator both need depth 2.
    depth: 2,
  })
  return docs[0] || null
})

// Keyed by a normalized string rather than the caller's array, so two
// components asking for the same article IDs in the same request share one
// query instead of memoizing on array identity.
const queryVolumesForArticleKey = cache(async (key: string): Promise<Volume[]> => {
  const articleIds = key.split(",").map(Number)

  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "volumes",
    draft,
    // Every volume holding one of the articles (0 lifts Payload's limit).
    limit: 0,
    overrideAccess: draft,
    pagination: false,
    where: {
      articles: {
        in: articleIds,
      },
    },
    depth: 0,
  })

  return docs
})

/** Resolves the volumes containing any of `articleIds` in a single query. */
export const queryVolumesForArticles = async (articleIds: number[]): Promise<Volume[]> => {
  if (!articleIds.length) return []

  const key = Array.from(new Set(articleIds))
    .sort((a, b) => a - b)
    .join(",")

  return queryVolumesForArticleKey(key)
}

export const queryPageBySlug = cache(async (slug: string) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "pages",
    draft,
    limit: 1,
    pagination: false,
    overrideAccess: draft,
    where: {
      slug: {
        equals: slug,
      },
    },
    // Load-bearing since relationships resolve natively: layout blocks ->
    // articles -> authors needs depth 2.
    depth: 2,
  })

  return docs[0] || null
})

/**
 * The site page a route of the site's own reads (`SITE_PAGES`), by its key: the published
 * version, or the latest draft in draft mode. Null until a deploy has created it, and outside
 * draft mode until an editor has published it.
 */
export const querySitePage = cache(async (key: NonNullable<Page["key"]>) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "pages",
    draft,
    limit: 1,
    pagination: false,
    overrideAccess: draft,
    where: { key: { equals: key } },
    depth: 1,
  })
  return docs[0] ?? null
})

/** The policies an editor has published, to link where the site footer isn't. */
export const queryPolicyPages = cache(async (): Promise<Pick<Page, "title" | "slug">[]> => {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "pages",
    draft: false,
    limit: POLICY_PAGE_SLUGS.length,
    pagination: false,
    overrideAccess: false,
    where: { slug: { in: [...POLICY_PAGE_SLUGS] } },
    depth: 0,
    select: { title: true, slug: true },
  })
  return POLICY_PAGE_SLUGS.flatMap((slug) => docs.filter((page) => page.slug === slug))
})
