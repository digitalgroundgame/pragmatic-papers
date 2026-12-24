import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook } from "payload"

import type { Article } from "@/payload-types"

import { ARTICLE_FLAGS_SLUG } from "../reasons"

/** Closes a trashed article's flag, whose notice would link to a page that no longer opens. */
export const closeFlagsOnTrash: CollectionAfterChangeHook<Article> = async ({
  doc,
  previousDoc,
  req,
}) => {
  if (!doc.deletedAt || previousDoc?.deletedAt) return doc
  await req.payload.update({
    collection: ARTICLE_FLAGS_SLUG,
    where: { article: { equals: doc.id }, status: { equals: "open" } },
    data: { status: "fixed" },
    overrideAccess: true,
    req,
  })
  return doc
}

/**
 * Deletes an article's flags with it. Their `article` column is NOT NULL but its foreign key is
 * ON DELETE SET NULL, so Postgres would reject the delete.
 */
export const deleteFlagsWithArticle: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: ARTICLE_FLAGS_SLUG,
    where: { article: { equals: id } },
    overrideAccess: true,
    req,
  })
}
