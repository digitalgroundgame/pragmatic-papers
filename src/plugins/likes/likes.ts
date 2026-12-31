import type { CollectionSlug, PayloadRequest, Where } from "payload"

import { publishedDocs } from "@/utilities/publishedDocs"
import { relationshipId } from "@/utilities/relationships"

import { ALLOW_LIKES_FIELD, LIKES_SLUG } from "./constants"
import { showsCounts } from "./settings"
import type { Likes, LikesUser, MyLikes, ResolvedLikesConfig } from "./types"

type Id = number | string

const collection = LIKES_SLUG as CollectionSlug

const likeOf = (user: LikesUser, article: Id): Where => ({
  and: [{ user: { equals: user.id } }, { article: { equals: article } }],
})

async function likes(user: LikesUser, article: Id, req: PayloadRequest): Promise<boolean> {
  const { totalDocs } = await req.payload.count({
    collection,
    where: likeOf(user, article),
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

/** Whether readers can like it: it's published, and its likes aren't turned off. */
export async function takesLikes(
  article: Id,
  config: ResolvedLikesConfig,
  req: PayloadRequest,
): Promise<boolean> {
  const { totalDocs } = await req.payload.count({
    collection: config.targetSlug,
    where: {
      and: [
        { id: { equals: article } },
        { _status: { equals: "published" } },
        { [ALLOW_LIKES_FIELD]: { not_equals: false } },
      ],
    },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

/** How many people like an article, whether or not readers see it. */
export async function countLikes(article: Id, req: PayloadRequest): Promise<number> {
  const { totalDocs } = await req.payload.count({
    collection,
    where: { article: { equals: article } },
    overrideAccess: true,
    req,
  })
  return totalDocs
}

/** An article's likes, as `user` sees them. */
export async function readLikes(
  user: LikesUser | null,
  article: Id,
  config: ResolvedLikesConfig,
  req: PayloadRequest,
): Promise<Likes> {
  const [shown, count, liked] = await Promise.all([
    showsCounts(config, req),
    countLikes(article, req),
    user ? likes(user, article, req) : false,
  ])
  return {
    count: shown && count >= config.showCountFrom ? count : null,
    liked,
    signedIn: user !== null,
  }
}

/** How many liked articles the account page lists. */
const LISTED = 5

/** The published articles `user` liked last. */
export async function likedArticles(
  user: LikesUser,
  config: ResolvedLikesConfig,
  req: PayloadRequest,
): Promise<MyLikes> {
  const { docs } = await req.payload.find({
    collection,
    where: { user: { equals: user.id } },
    sort: "-likedAt",
    // Some may have been unpublished since.
    limit: LISTED * 4,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const liked = (docs as unknown as { article: number; likedAt: string }[]).map((row) => ({
    id: relationshipId(row.article)!,
    likedAt: row.likedAt,
  }))
  const published = await publishedDocs(
    req.payload,
    config.targetSlug,
    liked.map(({ id }) => id),
    req,
  )
  return {
    articles: liked
      .flatMap(({ id, likedAt }) => {
        const article = published.get(String(id))
        return article ? [{ ...article, likedAt }] : []
      })
      .slice(0, LISTED),
  }
}

/** Makes `user` like the article, or not. Asking for what's already so changes nothing. */
export async function setLike(
  user: LikesUser,
  article: Id,
  liked: boolean,
  req: PayloadRequest,
): Promise<void> {
  if (!liked) {
    await req.payload.delete({
      collection,
      where: likeOf(user, article),
      overrideAccess: true,
      req,
    })
    return
  }
  if (await likes(user, article, req)) return
  try {
    await req.payload.create({
      collection,
      data: { user: user.id, article, likedAt: new Date().toISOString() } as never,
      overrideAccess: true,
      depth: 0,
      req,
    })
  } catch (err) {
    // Two tabs liking at once: the unique index keeps one row, and this one lost.
    if (!(await likes(user, article, req))) throw err
  }
}
