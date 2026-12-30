import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  Payload,
  PayloadRequest,
} from "payload"

import { isEditor, STAFF_ROLES } from "@/access/roles"
import type { Suggestion, User } from "@/payload-types"
import { clearNotices, notify, updateNotices } from "@/plugins/notifications/inbox"
import { relationshipId } from "@/utilities/relationships"
import { truncate } from "@/utilities/truncate"

import { articlePeople } from "../articlePeople"
import { SUGGESTION_TYPE, SUGGESTION_MESSAGE_TYPE } from "../notifications"
import { reasonLabels } from "../reasons"

const target = (suggestion: Suggestion) => ({
  type: SUGGESTION_TYPE.slug,
  key: String(suggestion.id),
})

type Message = NonNullable<Suggestion["messages"]>[number]

/** Keyed by when it was said: the bell remembers a key as read, and a suggestion gets many messages. */
const messageTarget = (suggestion: Suggestion, message: Message) => ({
  type: SUGGESTION_MESSAGE_TYPE.slug,
  key: `${suggestion.id}:${new Date(message.at).getTime()}`,
})

const summaryOf = ({ reasons, note }: Suggestion): string => {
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

/** Only a suggestion's last message has a notice: each one replaces the one it answers. */
async function clearLastMessage(
  context: { payload: Payload; req: PayloadRequest },
  suggestion: Suggestion,
): Promise<void> {
  const last = suggestion.messages?.at(-1)
  if (last) await clearNotices(context, messageTarget(suggestion, last))
}

async function clearSuggestion(
  context: { payload: Payload; req: PayloadRequest },
  suggestion: Suggestion,
): Promise<void> {
  await clearNotices(context, target(suggestion))
  await clearLastMessage(context, suggestion)
}

const articleHref = (id: number, req: PayloadRequest): string =>
  `${req.payload.config.routes.admin}/collections/articles/${id}`

/**
 * Who hears that a suggestion is ready for another look: the editor who last spoke or raised it, or
 * every editor when only writers have, or that editor has since left.
 */
function editorsToTell(suggestion: Suggestion, editors: number[]): number[] {
  const spoke = (suggestion.messages ?? [])
    .filter(({ kind }) => kind !== "ready")
    .map(({ by }) => by)
  const theirs = [...spoke.reverse(), suggestion.suggestedBy]
    .map((person) => relationshipId(person))
    .find((id) => id !== null && editors.includes(id))
  return theirs ? [theirs] : editors
}

const messageTitle = (kind: Message["kind"], article: string, name: string): string => {
  if (kind === "ready") return `“${article}” is ready for another look`
  if (kind === "not-yet") return `“${article}” isn't ready yet`
  return `${name} replied about “${article}”`
}

/** Tells the other side of a suggestion what was just said. */
async function notifyOfMessage(
  suggestion: Suggestion,
  message: Message,
  req: PayloadRequest,
): Promise<void> {
  const id = relationshipId(suggestion.article) as number
  const { title, people } = await articlePeople(id, req)
  const name = (req.user as User | null)?.name ?? "Someone"
  const users =
    message.kind === "ready"
      ? editorsToTell(suggestion, (await audience([], req)).editors)
      : (await audience(people, req)).writers
  await notify({ payload: req.payload, req }, users, {
    ...messageTarget(suggestion, message),
    title: messageTitle(message.kind, title, name),
    summary: `From ${name}${message.body ? `: ${truncate(message.body, 140)}` : ""}`,
    href: articleHref(id, req),
    date: new Date().toISOString(),
  })
}

/**
 * Tells an article's writers and the other editors of a suggestion, until it's fixed, and
 * each side what the other says about it.
 */
export const notifyOfSuggestion: CollectionAfterChangeHook<Suggestion> = async ({
  doc,
  previousDoc,
  req,
}) => {
  const context = { payload: req.payload, req }
  if (doc.status === "fixed") {
    if (previousDoc?.status !== "fixed") await clearSuggestion(context, doc)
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
    title: askingForHelp || `New suggestion for your article “${title}”`,
  })
  await notify(context, editors, {
    ...notice,
    title: askingForHelp || `New suggestion for “${title}”`,
  })
  return doc
}

export const clearSuggestionNotices: CollectionAfterDeleteHook<Suggestion> = async ({
  doc,
  req,
}) => {
  await clearSuggestion({ payload: req.payload, req }, doc)
  return doc
}
