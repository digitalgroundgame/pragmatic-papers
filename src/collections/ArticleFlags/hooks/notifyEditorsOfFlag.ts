import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from "payload"

import type { ArticleFlag } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { relationshipId } from "@/utilities/relationships"
import { truncate } from "@/utilities/truncate"

import { ARTICLE_FLAGGED_TYPE } from "../notifications"
import { reasonLabels } from "../reasons"

const target = (flag: ArticleFlag) => ({ type: ARTICLE_FLAGGED_TYPE.slug, key: String(flag.id) })

const summaryOf = ({ reasons, note }: ArticleFlag): string => {
  const labels = reasonLabels(reasons).join(", ")
  return note ? `${labels}: ${truncate(note, 140)}` : labels
}

async function otherEditors(req: PayloadRequest): Promise<number[]> {
  const { docs } = await req.payload.find({
    collection: "users",
    where: {
      and: [
        { roles: { in: ["editor", "chief-editor", "admin"] } },
        ...(req.user ? [{ id: { not_equals: req.user.id } }] : []),
      ],
    },
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map(({ id }) => id)
}

/** Tells every other editor when an article is flagged, and takes it back once it's fixed. */
export const notifyEditorsOfFlag: CollectionAfterChangeHook<ArticleFlag> = async ({
  doc,
  previousDoc,
  req,
}) => {
  const context = { payload: req.payload, req }
  if (doc.status === "fixed") {
    if (previousDoc?.status !== "fixed") await clearNotices(context, target(doc))
    return doc
  }
  if (previousDoc?.status === "open") {
    await updateNotices(context, target(doc), { summary: summaryOf(doc) })
    return doc
  }

  const id = relationshipId(doc.article)
  const article = await req.payload.findByID({
    collection: "articles",
    id: id as number,
    draft: true,
    depth: 0,
    select: { title: true },
    overrideAccess: true,
    req,
  })
  await notify(context, await otherEditors(req), {
    ...target(doc),
    title: `“${article.title}” needs work`,
    summary: summaryOf(doc),
    href: `${req.payload.config.routes.admin}/collections/articles/${id}`,
    date: new Date().toISOString(),
  })
  return doc
}

export const clearFlagNotices: CollectionAfterDeleteHook<ArticleFlag> = async ({ doc, req }) => {
  await clearNotices({ payload: req.payload, req }, target(doc))
  return doc
}
