import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import { type DocSummary, publishedDocs } from "@/utilities/publishedDocs"
import { relationshipId } from "@/utilities/relationships"

import { READS_SLUG, VISITS_FIELD } from "./constants"
import { streakAt, visitsOf } from "./days"
import { type Group, publishedGroups } from "./groups"
import type { MyReading, ReadingUser, ResolvedReadingConfig } from "./types"

/** How many volumes, and how many latest reads, the account page lists. */
const VOLUMES_LISTED = 6
const RECENT_LISTED = 3

/** When `user` read each article they've read, by ID, latest first. */
export async function readsBy(
  payload: Payload,
  user: ReadingUser,
  req?: Partial<PayloadRequest>,
): Promise<Map<string, string>> {
  const { docs } = await payload.find({
    collection: READS_SLUG as CollectionSlug,
    where: { user: { equals: user.id } },
    select: { article: true, readAt: true } as never,
    sort: "-readAt",
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const reads = new Map<string, string>()
  for (const doc of docs as unknown as { article?: unknown; readAt: string }[]) {
    const id = relationshipId(doc.article as never)
    if (id !== null) reads.set(String(id), doc.readAt)
  }
  return reads
}

/** A reader's totals, how far they are through the volumes they've started, and what they read last. */
export async function readingTotals(
  payload: Payload,
  user: ReadingUser,
  config: ResolvedReadingConfig,
  now: number,
  req?: Partial<PayloadRequest>,
): Promise<MyReading> {
  const [reads, groups] = await Promise.all([
    readsBy(payload, user, req),
    publishedGroups(payload, config.groups, req),
  ])
  const visits = visitsOf(user, VISITS_FIELD)

  const readIds = [...reads.keys()]
  const finished = (group: Group) => group.members.every((id) => reads.has(id))
  // `readIds` runs latest first, so a group's lowest place in it is its last read.
  const lastRead = (group: Group) => readIds.findIndex((id) => group.members.includes(id))
  const underWay = (groups ?? [])
    .map((group) => ({ group, place: lastRead(group) }))
    .filter(({ group, place }) => place !== -1 && !finished(group))
    .sort((a, b) => a.place - b.place)
    .slice(0, VOLUMES_LISTED)
    .map(({ group }) => ({
      ...group,
      unread: group.members.filter((id) => !reads.has(id)),
    }))
  // Some of the latest may have been unpublished since.
  const latest = readIds.slice(0, RECENT_LISTED * 4)
  const articles = await publishedDocs(
    payload,
    config.articlesSlug,
    [...underWay.flatMap(({ unread }) => unread), ...latest],
    req,
  )

  return {
    articlesRead: reads.size,
    volumesRead: groups && groups.filter(finished).length,
    daysVisited: visits.daysVisited,
    currentStreak: streakAt(visits, now),
    longestStreak: visits.longestStreak,
    volumes:
      groups &&
      underWay.map(({ members, unread, ...group }) => ({
        ...group,
        articles: members.length,
        read: members.length - unread.length,
        next: unread.map((id) => articles.get(id)).find((article) => article) ?? null,
      })),
    recent: latest
      .flatMap((id): (DocSummary & { readAt: string })[] => {
        const article = articles.get(id)
        return article ? [{ ...article, readAt: reads.get(id)! }] : []
      })
      .slice(0, RECENT_LISTED),
  }
}
