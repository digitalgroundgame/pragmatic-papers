import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload"

import type { Article } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { readersChange } from "@/utilities/readersCopy"
import { relationshipId } from "@/utilities/relationships"
import { docPath } from "@/utilities/routes"

/** The bell type writers can mute: their own articles going live. */
export const ARTICLE_PUBLISHED_TYPE = {
  slug: "article-published",
  label: "My articles published",
  description: "When an article you wrote goes live.",
}

// A notice is never worth failing the save over.
async function tryNotices(
  req: Parameters<CollectionAfterChangeHook>[0]["req"],
  id: number | string,
  write: () => Promise<unknown>,
): Promise<void> {
  try {
    await write()
  } catch (error) {
    req.payload.logger.error({ err: error }, `Couldn't update the bell for article ${id}`)
  }
}

/**
 * Tells each author in the bell when their article goes live: on the save that first shows it
 * to readers, scheduled publishes included, and never on a later edit, an autosave or a
 * re-publish (`notify` tells each author about an article once). A live article's new slug
 * moves the notices' link with it. Seeds and imports, which set `disableRevalidate`, tell no one.
 */
export const notifyAuthorsOnPublish: CollectionAfterChangeHook<Article> = async ({
  collection,
  doc,
  previousDoc,
  req,
}) => {
  if (req.context.disableRevalidate) return doc
  const change = await readersChange({ collection, doc, previousDoc, req })
  if (!change || !change.after) return doc
  const slug = doc.slug
  if (change.before) {
    if (slug && change.before.slug !== slug) {
      await tryNotices(req, doc.id, () =>
        updateNotices(
          { payload: req.payload, req },
          { type: ARTICLE_PUBLISHED_TYPE.slug, key: String(doc.id) },
          { href: docPath("articles", slug) },
        ),
      )
    }
    return doc
  }

  const authors = (doc.authors ?? [])
    .map((author) => relationshipId(author))
    .filter((id): id is number => typeof id === "number")
  if (authors.length === 0 || !slug) return doc

  await tryNotices(req, doc.id, () =>
    notify({ payload: req.payload, req }, authors, {
      type: ARTICLE_PUBLISHED_TYPE.slug,
      key: String(doc.id),
      title: `Your article “${doc.title}” is live`,
      href: docPath("articles", slug),
      date: doc.publishedAt ?? new Date().toISOString(),
    }),
  )
  return doc
}

/** Takes a deleted article's notices out of the bell, so none links to a 404. */
export const clearPublishNotices: CollectionAfterDeleteHook<Article> = async ({ doc, req }) => {
  await tryNotices(req, doc.id, () =>
    clearNotices(
      { payload: req.payload, req },
      { type: ARTICLE_PUBLISHED_TYPE.slug, key: String(doc.id) },
    ),
  )
  return doc
}
