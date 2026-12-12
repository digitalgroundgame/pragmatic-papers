import type { CollectionAfterChangeHook } from "payload"

import type { Article } from "@/payload-types"
import { notify } from "@/plugins/notifications/inbox"
import { readersChange } from "@/utilities/readersCopy"
import { relationshipId } from "@/utilities/relationships"
import { docPath } from "@/utilities/routes"

/** The bell type writers can mute: their own articles going live. */
export const ARTICLE_PUBLISHED_TYPE = {
  slug: "article-published",
  label: "My articles published",
  description: "When an article you wrote goes live.",
}

/**
 * Tells each author in the bell when their article goes live: on the save that first shows it
 * to readers, scheduled publishes included, and never on a later edit, an autosave or a
 * re-publish (`notify` tells each author about an article once). Seeds and imports, which
 * set `disableRevalidate`, tell no one.
 */
export const notifyAuthorsOnPublish: CollectionAfterChangeHook<Article> = async ({
  collection,
  doc,
  previousDoc,
  req,
}) => {
  if (req.context.disableRevalidate) return doc
  const change = await readersChange({ collection, doc, previousDoc, req })
  if (!change || change.before || !change.after) return doc

  const authors = (doc.authors ?? [])
    .map((author) => relationshipId(author))
    .filter((id): id is number => typeof id === "number")
  if (authors.length === 0 || !doc.slug) return doc

  try {
    await notify({ payload: req.payload, req }, authors, {
      type: ARTICLE_PUBLISHED_TYPE.slug,
      key: String(doc.id),
      title: `Your article “${doc.title}” is live`,
      href: docPath("articles", doc.slug),
      date: doc.publishedAt ?? new Date().toISOString(),
    })
  } catch (error) {
    // A notice is never worth failing the publish over.
    req.payload.logger.error({ err: error }, `Couldn't notify the authors of article ${doc.id}`)
  }
  return doc
}
