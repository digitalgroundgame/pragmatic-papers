import type { CollectionBeforeDeleteHook, CollectionSlug } from "payload"

import { LIKES_SLUG } from "../constants"

/** Deletes the likes whose `field` is the document being deleted, which they can't outlive. */
const deleteLikesBy =
  (field: "user" | "article"): CollectionBeforeDeleteHook =>
  async ({ id, req }) => {
    await req.payload.delete({
      collection: LIKES_SLUG as CollectionSlug,
      where: { [field]: { equals: id } },
      overrideAccess: true,
      req,
    })
  }

export const deleteUsersLikes = deleteLikesBy("user")
export const deleteArticlesLikes = deleteLikesBy("article")
