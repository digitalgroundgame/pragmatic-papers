import type { Payload, PayloadRequest, Where } from "payload"

import type { NotificationSource, NotificationType } from "../types"
import { INBOX_SLUG } from "./collection"

export { INBOX_SLUG, inboxCollection } from "./collection"

/** How many of a type the bell lists for one user. */
export const INBOX_LIMIT = 50

export interface Notice {
  /** The source's type slug. */
  type: string
  /** What it's about within its type; a user is told about each key once. */
  key: string
  title: string
  summary?: string
  href: string
  /** ISO date-time it happened. */
  date: string
}

const relationId = (value: unknown): number | string | null => {
  if (typeof value === "number" || typeof value === "string") return value
  if (value && typeof value === "object" && "id" in value) return (value as { id: number }).id
  return null
}

/**
 * Puts a notice in each user's inbox, skipping anyone already told about the same key, so a
 * second publish or a retried job doesn't repeat it. Pass `req` from a hook, so the rows join
 * its transaction.
 */
export async function notify(
  { payload, req }: { payload: Payload; req?: PayloadRequest },
  users: (number | string)[],
  notice: Notice,
): Promise<number> {
  const ids = [...new Set(users)]
  if (ids.length === 0) return 0
  const told = await payload.find({
    collection: INBOX_SLUG,
    where: {
      and: [
        { type: { equals: notice.type } },
        { key: { equals: notice.key } },
        { user: { in: ids } },
      ],
    },
    depth: 0,
    limit: ids.length,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const already = new Set(told.docs.map((doc) => String(relationId(doc.user))))
  const fresh = ids.filter((id) => !already.has(String(id)))
  for (const user of fresh) {
    await payload.create({
      collection: INBOX_SLUG,
      data: { ...notice, user: user as number },
      overrideAccess: true,
      req,
    })
  }
  return fresh.length
}

type Target = Pick<Notice, "type" | "key">

const targetWhere = ({ type, key }: Target): Where => ({
  and: [{ type: { equals: type } }, { key: { equals: key } }],
})

/** Changes every user's notice about `key`, such as its link once what it points at moves. */
export async function updateNotices(
  { payload, req }: { payload: Payload; req?: PayloadRequest },
  target: Target,
  data: Partial<Pick<Notice, "title" | "summary" | "href">>,
): Promise<void> {
  await payload.update({
    collection: INBOX_SLUG,
    where: targetWhere(target),
    data,
    overrideAccess: true,
    req,
  })
}

/** Removes every user's notice about `key`, once what it points at is gone. */
export async function clearNotices(
  { payload, req }: { payload: Payload; req?: PayloadRequest },
  target: Target,
): Promise<void> {
  await payload.delete({
    collection: INBOX_SLUG,
    where: targetWhere(target),
    overrideAccess: true,
    req,
  })
}

/** A bell source for one type of inbox notice: the user's own, newest first. */
export const inboxSource = ({
  type,
  enabled,
}: {
  type: NotificationType
  enabled?: NotificationSource["enabled"]
}): NotificationSource => ({
  type,
  enabled,
  itemsFor: async ({ payload, user }) => {
    const { docs } = await payload.find({
      collection: INBOX_SLUG,
      where: { and: [{ user: { equals: user.id } }, { type: { equals: type.slug } }] },
      sort: "-date",
      limit: INBOX_LIMIT,
      depth: 0,
      overrideAccess: true,
    })
    return docs.map((doc) => ({
      id: doc.key,
      title: doc.title,
      ...(doc.summary ? { summary: doc.summary } : {}),
      href: doc.href,
      date: doc.date,
    }))
  },
})
