import { sql, type SQL } from "@payloadcms/db-postgres/drizzle"
import { cache } from "react"

import { getPayloadClient } from "@/data/payload"
import type { Media as MediaType } from "@/payload-types"

/**
 * Reads for the topics list, through the adapter's Drizzle instance. `sql` comes from
 * `@payloadcms/db-postgres/drizzle`, which re-exports `drizzle-orm` alone: the package's
 * root entry can't go in Storybook's browser bundle, and blocks may import these reads.
 */
const rows = async <T extends Record<string, unknown>>(query: SQL): Promise<T[]> => {
  const payload = await getPayloadClient()
  const result = await payload.db.drizzle.execute<T>(query)
  return result.rows as T[]
}

/** Published articles per topic, by topic id. */
export const articleCountsByTopic = cache(async (): Promise<Map<number, number>> => {
  const counts = await rows<{ id: number; count: number }>(sql`
    SELECT r.topics_id AS id, COUNT(*)::int AS count
      FROM articles_rels r JOIN articles a ON a.id = r.parent_id AND a._status = 'published'
                                     AND a.deleted_at IS NULL
     WHERE r.path = 'topics' GROUP BY r.topics_id
  `)
  return new Map(counts.map((c) => [c.id, c.count]))
})

/** Each topic's cover until it has its own: the picture of its newest published article. */
export const topicCovers = cache(async (): Promise<Map<number, MediaType>> => {
  const picks = await rows<{ topic: number; media: number }>(sql`
    SELECT DISTINCT ON (r.topics_id) r.topics_id AS topic, a.meta_image_id AS media
      FROM articles_rels r JOIN articles a ON a.id = r.parent_id AND a._status = 'published'
                                     AND a.deleted_at IS NULL
     WHERE r.path = 'topics' AND a.meta_image_id IS NOT NULL
     ORDER BY r.topics_id, a.published_at DESC NULLS LAST
  `)
  if (!picks.length) return new Map()
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "media",
    where: { id: { in: picks.map((p) => p.media) } },
    pagination: false,
    depth: 0,
  })
  const byId = new Map(docs.map((d) => [d.id, d]))
  return new Map(
    picks.flatMap((p) => {
      const media = byId.get(p.media)
      return media ? [[p.topic, media] as const] : []
    }),
  )
})
