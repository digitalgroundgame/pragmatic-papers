import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  Payload,
  PayloadRequest,
} from "payload"

import { STAFF_ROLES } from "@/access/roles"
import type { ArticleFlag, User } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { relationshipId } from "@/utilities/relationships"
import { truncate } from "@/utilities/truncate"

import { articlePeople } from "../articlePeople"
import { ARTICLE_FLAGGED_TYPE, FLAG_READY_TYPE } from "../notifications"
import { reasonLabels } from "../reasons"

const target = (flag: ArticleFlag) => ({ type: ARTICLE_FLAGGED_TYPE.slug, key: String(flag.id) })

/** Keyed by when it was said: the bell remembers a key as read, and a flag can be answered twice. */
const readyTarget = (flag: ArticleFlag) => ({
  type: FLAG_READY_TYPE.slug,
  key: `${flag.id}:${new Date(flag.readyAt as string).getTime()}`,
})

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

async function clearFlag(
  context: { payload: Payload; req: PayloadRequest },
  flag: ArticleFlag,
): Promise<void> {
  await clearNotices(context, target(flag))
  if (flag.readyAt) await clearNotices(context, readyTarget(flag))
}

const articleHref = (id: number, req: PayloadRequest): string =>
  `${req.payload.config.routes.admin}/collections/articles/${id}`

/**
 * Tells whoever raised the flag that it's ready for another look, or every editor when that was
 * a writer asking for help or someone who no longer edits.
 */
async function notifyOfAnswer(flag: ArticleFlag, req: PayloadRequest): Promise<void> {
  const id = relationshipId(flag.article) as number
  const { title } = await articlePeople(id, req)
  const { editors } = await audience([], req)
  const raisedBy = relationshipId(flag.flaggedBy)
  const from = `From ${(req.user as User | null)?.name ?? "its writer"}`
  await notify(
    { payload: req.payload, req },
    raisedBy !== null && editors.includes(raisedBy) ? [raisedBy] : editors,
    {
      ...readyTarget(flag),
      title: `“${title}” is ready for another look`,
      summary: flag.reply ? `${from}: ${truncate(flag.reply, 140)}` : from,
      href: articleHref(id, req),
      date: new Date().toISOString(),
    },
  )
}

/**
 * Tells an article's writers and the other editors it's flagged, until it's fixed, and an editor
 * when its writers answer.
 */
export const notifyOfFlag: CollectionAfterChangeHook<ArticleFlag> = async ({
  doc,
  previousDoc,
  req,
}) => {
  const context = { payload: req.payload, req }
  if (doc.status === "fixed") {
    if (previousDoc?.status !== "fixed") await clearFlag(context, doc)
    return doc
  }
  if (previousDoc?.status === "open") {
    if (doc.readyAt && !previousDoc.readyAt) {
      await notifyOfAnswer(doc, req)
      return doc
    }
    if (previousDoc.readyAt && !doc.readyAt) await clearNotices(context, readyTarget(previousDoc))
    await updateNotices(context, target(doc), { summary: summaryOf(doc) })
    return doc
  }

  const id = relationshipId(doc.article) as number
  const { title, people } = await articlePeople(id, req)
  const { writers, editors } = await audience(people, req)
  const notice = {
    ...target(doc),
    summary: summaryOf(doc),
    href: articleHref(id, req),
    date: new Date().toISOString(),
  }
  const user = req.user as User | null
  const askingForHelp =
    user && people.includes(user.id) && `${user.name} wants help with “${title}”`
  await notify(context, writers, {
    ...notice,
    title: askingForHelp || `Your article “${title}” needs work`,
  })
  await notify(context, editors, { ...notice, title: askingForHelp || `“${title}” needs work` })
  return doc
}

export const clearFlagNotices: CollectionAfterDeleteHook<ArticleFlag> = async ({ doc, req }) => {
  await clearFlag({ payload: req.payload, req }, doc)
  return doc
}
