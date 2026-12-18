import type { PayloadRequest, Where } from "payload"

import type { Article, User } from "@/payload-types"

export type MyArticle = Pick<Article, "id" | "title" | "updatedAt" | "publishedAt"> & {
  status: "draft" | "published"
}

/** How many articles the widget lists. */
export const MY_ARTICLES_LIMIT = 8

/** Articles the user is credited on or started. */
export const myArticlesWhere = (user: User): Where => ({
  or: [{ authors: { contains: user.id } }, { createdBy: { equals: user.id } }],
})

/**
 * The user's most recently edited articles, newest draft first, read as the user (their access
 * applies) and as drafts, so an article shows its latest title and whether it's live.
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
  return docs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    updatedAt: doc.updatedAt,
    publishedAt: doc.publishedAt,
    status: doc._status === "published" ? "published" : "draft",
  }))
}
