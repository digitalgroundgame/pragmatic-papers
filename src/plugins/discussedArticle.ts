import type { PayloadRequest } from "payload"

import { relationshipId } from "@/utilities/relationships"

import { commentingOf } from "./comments/commenting"
import { commentsOn } from "./signIn"

const LATEST_COMMENTS = 100
const NEWEST_ARTICLES = 10

/**
 * The published article with the most of the latest comments, of those still taking them, or the
 * newest one where nobody has commented. Null while comments are off.
 */
export async function discussedArticle(req: PayloadRequest): Promise<number | null> {
  if (!(await commentsOn(req.payload))) return null
  const all = { depth: 0, pagination: false, overrideAccess: true, req } as const
  const { docs: comments } = await req.payload.find({
    collection: "comments",
    where: { status: { equals: "published" } },
    select: { target: true },
    sort: "-createdAt",
    limit: LATEST_COMMENTS,
    ...all,
  })
  const counts = new Map<number, number>()
  for (const { target } of comments) {
    const id = relationshipId(target)
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const published = { _status: { equals: "published" } } as const
  const select = { commenting: true } as const
  const takesComments = (article: object) => commentingOf(article) === "open"

  const { docs: discussed } = counts.size
    ? await req.payload.find({
        collection: "articles",
        where: { and: [{ id: { in: [...counts.keys()] } }, published] },
        select,
        ...all,
      })
    : { docs: [] }
  const busiest = discussed
    .filter(takesComments)
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))[0]
  if (busiest) return busiest.id

  const { docs: newest } = await req.payload.find({
    collection: "articles",
    where: published,
    select,
    sort: "-publishedAt",
    limit: NEWEST_ARTICLES,
    ...all,
  })
  return newest.find(takesComments)?.id ?? null
}
