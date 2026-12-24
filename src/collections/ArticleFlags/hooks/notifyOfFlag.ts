import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  Payload,
  PayloadRequest,
} from "payload"

import { isEditor, STAFF_ROLES } from "@/access/roles"
import type { ArticleFlag, User } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { relationshipId } from "@/utilities/relationships"
import { truncate } from "@/utilities/truncate"

import { articlePeople } from "../articlePeople"
import { ARTICLE_FLAGGED_TYPE, FLAG_MESSAGE_TYPE } from "../notifications"
import { reasonLabels } from "../reasons"

const target = (flag: ArticleFlag) => ({ type: ARTICLE_FLAGGED_TYPE.slug, key: String(flag.id) })

type Message = NonNullable<ArticleFlag["messages"]>[number]

/** Keyed by when it was said: the bell remembers a key as read, and a flag gets many messages. */
const messageTarget = (flag: ArticleFlag, message: Message) => ({
  type: FLAG_MESSAGE_TYPE.slug,
  key: `${flag.id}:${new Date(message.at).getTime()}`,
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

/** Only a flag's last message has a notice: each one replaces the one it answers. */
async function clearLastMessage(
  context: { payload: Payload; req: PayloadRequest },
  flag: ArticleFlag,
): Promise<void> {
  const last = flag.messages?.at(-1)
  if (last) await clearNotices(context, messageTarget(flag, last))
}

async function clearFlag(
  context: { payload: Payload; req: PayloadRequest },
  flag: ArticleFlag,
): Promise<void> {
  await clearNotices(context, target(flag))
  await clearLastMessage(context, flag)
}

const articleHref = (id: number, req: PayloadRequest): string =>
  `${req.payload.config.routes.admin}/collections/articles/${id}`

/**
 * Who hears that a flag is ready for another look: the editor who last spoke or raised it, or
 * every editor when only writers have, or that editor has since left.
 */
function editorsToTell(flag: ArticleFlag, editors: number[]): number[] {
  const spoke = (flag.messages ?? []).filter(({ kind }) => kind !== "ready").map(({ by }) => by)
  const theirs = [...spoke.reverse(), flag.flaggedBy]
    .map((person) => relationshipId(person))
    .find((id) => id !== null && editors.includes(id))
  return theirs ? [theirs] : editors
}

const messageTitle = (kind: Message["kind"], article: string, name: string): string => {
  if (kind === "ready") return `“${article}” is ready for another look`
  if (kind === "not-yet") return `“${article}” isn't ready yet`
  return `${name} replied about “${article}”`
}

/** Tells the other side of a flag what was just said. */
async function notifyOfMessage(
  flag: ArticleFlag,
  message: Message,
  req: PayloadRequest,
): Promise<void> {
  const id = relationshipId(flag.article) as number
  const { title, people } = await articlePeople(id, req)
  const name = (req.user as User | null)?.name ?? "Someone"
  const users =
    message.kind === "ready"
      ? editorsToTell(flag, (await audience([], req)).editors)
      : (await audience(people, req)).writers
  await notify({ payload: req.payload, req }, users, {
    ...messageTarget(flag, message),
    title: messageTitle(message.kind, title, name),
    summary: `From ${name}${message.body ? `: ${truncate(message.body, 140)}` : ""}`,
    href: articleHref(id, req),
    date: new Date().toISOString(),
  })
}

/**
 * Tells an article's writers and the other editors it's flagged, until it's fixed, and
 * each side what the other says about it.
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
    const said = doc.messages?.at(-1)
    if (said && (doc.messages?.length ?? 0) > (previousDoc.messages?.length ?? 0)) {
      await clearLastMessage(context, previousDoc)
      await notifyOfMessage(doc, said, req)
      return doc
    }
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
  const askingForHelp = user && !isEditor(user) && `${user.name} wants help with “${title}”`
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
