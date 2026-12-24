import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook } from "payload"

import type { Article } from "@/payload-types"

import { SUGGESTIONS_SLUG } from "../reasons"

/** Closes a trashed article's suggestion, whose notice would link to a page that no longer opens. */
export const closeSuggestionsOnTrash: CollectionAfterChangeHook<Article> = async ({
  doc,
  previousDoc,
  req,
}) => {
  if (!doc.deletedAt || previousDoc?.deletedAt) return doc
  await req.payload.update({
    collection: SUGGESTIONS_SLUG,
    where: { article: { equals: doc.id }, status: { equals: "open" } },
    data: { status: "fixed" },
    overrideAccess: true,
    req,
  })
  return doc
}

/**
 * Deletes an article's suggestions with it. Their `article` column is NOT NULL but its foreign key is
 * ON DELETE SET NULL, so Postgres would reject the delete.
 */
export const deleteSuggestionsWithArticle: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: SUGGESTIONS_SLUG,
    where: { article: { equals: id } },
    overrideAccess: true,
    req,
  })
}
