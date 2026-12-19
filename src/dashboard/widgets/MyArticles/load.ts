import type { PayloadRequest, Where } from "payload"

import type { Article, User } from "@/payload-types"

export type MyArticle = Pick<Article, "id" | "title" | "updatedAt" | "publishedAt"> & {
  /** `changed`: live, with edits since it was published that aren't live yet. */
  status: "draft" | "published" | "changed"
}

/** How many articles the widget lists. */
export const MY_ARTICLES_LIMIT = 8

/** Articles the user is credited on or started. */
export const myArticlesWhere = (user: User): Where => ({
  or: [{ authors: { contains: user.id } }, { createdBy: { equals: user.id } }],
})

/**
 * The user's most recently edited articles, newest draft first, read as the user (their access
 * applies) and as drafts, so an article shows its latest title. A second read of the published
 * copies says which are live, since an autosaved edit makes a live article's newest version a draft.
 */
export async function loadMyArticles(req: PayloadRequest): Promise<MyArticle[]> {
  const user = req.user as User | null
  if (!user) return []
  const { docs } = await req.payload.find({
    collection: "articles",
    where: myArticlesWhere(user),
    draft: true,
    depth: 0,
    limit: MY_ARTICLES_LIMIT,
    sort: "-updatedAt",
    overrideAccess: false,
    req,
    select: { title: true, updatedAt: true, publishedAt: true, _status: true },
  })
  if (docs.length === 0) return []
  const published = await req.payload.find({
    collection: "articles",
    where: { id: { in: docs.map((doc) => doc.id) }, _status: { equals: "published" } },
    depth: 0,
    limit: docs.length,
    pagination: false,
    overrideAccess: false,
    req,
    select: { _status: true },
  })
  const live = new Set(published.docs.map((doc) => doc.id))
  return docs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    updatedAt: doc.updatedAt,
    publishedAt: doc.publishedAt,
    status: doc._status === "published" ? "published" : live.has(doc.id) ? "changed" : "draft",
  }))
}
