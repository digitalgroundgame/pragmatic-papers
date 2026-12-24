import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from "payload"

import { STAFF_ROLES } from "@/access/roles"
import type { ArticleFlag } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { relationshipId } from "@/utilities/relationships"
import { truncate } from "@/utilities/truncate"

import { articlePeople } from "../articlePeople"
import { ARTICLE_FLAGGED_TYPE } from "../notifications"
import { reasonLabels } from "../reasons"

const target = (flag: ArticleFlag) => ({ type: ARTICLE_FLAGGED_TYPE.slug, key: String(flag.id) })

const summaryOf = ({ reasons, note }: ArticleFlag): string => {
  const labels = reasonLabels(reasons).join(", ")
  return note ? `${labels}: ${truncate(note, 140)}` : labels
}

/** Who hears, besides whoever is making the change: the article's people first, then editors. */
async function audience(
  people: number[],
  req: PayloadRequest,
): Promise<{ writers: number[]; editors: number[] }> {
  const { docs } = await req.payload.find({
    collection: "users",
    where: {
      and: [
        {
          or: [
            { roles: { in: ["editor", "chief-editor", "admin"] } },
            // Someone credited who has left the staff can't open the admin.
            { id: { in: people }, roles: { in: STAFF_ROLES } },
          ],
        },
        ...(req.user ? [{ id: { not_equals: req.user.id } }] : []),
      ],
    },
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const ids = docs.map(({ id }) => id)
  return {
    writers: ids.filter((id) => people.includes(id)),
    editors: ids.filter((id) => !people.includes(id)),
  }
}

/** Tells an article's writers and the other editors it's flagged, until it's fixed. */
export const notifyOfFlag: CollectionAfterChangeHook<ArticleFlag> = async ({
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

  const id = relationshipId(doc.article) as number
  const { title, people } = await articlePeople(id, req)
  const { writers, editors } = await audience(people, req)
  const notice = {
    ...target(doc),
    summary: summaryOf(doc),
    href: `${req.payload.config.routes.admin}/collections/articles/${id}`,
    date: new Date().toISOString(),
  }
  await notify(context, writers, { ...notice, title: `Your article “${title}” needs work` })
  await notify(context, editors, { ...notice, title: `“${title}” needs work` })
  return doc
}

export const clearFlagNotices: CollectionAfterDeleteHook<ArticleFlag> = async ({ doc, req }) => {
  await clearNotices({ payload: req.payload, req }, target(doc))
  return doc
}
