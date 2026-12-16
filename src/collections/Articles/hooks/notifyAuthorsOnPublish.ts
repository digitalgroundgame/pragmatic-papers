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
  const slug = doc.slug
  if (!change?.after || !slug) return doc
  const target = { type: ARTICLE_PUBLISHED_TYPE.slug, key: String(doc.id) }
  const href = docPath("articles", slug)

  if (!change.before) {
    const authors = (doc.authors ?? [])
      .map((author) => relationshipId(author))
      .filter((id): id is number => typeof id === "number")
    if (authors.length > 0) {
      await tryNotices(req, doc.id, () =>
        notify({ payload: req.payload, req }, authors, {
          ...target,
          title: `Your article “${doc.title}” is live`,
          href,
          date: doc.publishedAt ?? new Date().toISOString(),
        }),
      )
    }
  }
  // A slug changed while live, or while unpublished, leaves earlier notices on the old path.
  if (change.before?.slug !== slug) {
    await tryNotices(req, doc.id, () =>
      updateNotices({ payload: req.payload, req }, target, { href }),
    )
  }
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
