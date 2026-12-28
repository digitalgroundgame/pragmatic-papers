import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import { type DocSummary, publishedDocs } from "@/utilities/publishedDocs"
import { relationshipId } from "@/utilities/relationships"
import { docPath } from "@/utilities/routes"

import { READS_SLUG, VISITS_FIELD } from "./constants"
import { streakAt, visitsOf } from "./days"
import type { GroupProgress, MyReading, ReadingUser, ResolvedReadingConfig } from "./types"

/** How many volumes, and how many latest reads, the account page lists. */
const VOLUMES_LISTED = 6
const NEW_VOLUMES_LISTED = 3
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

/** A published group, with its articles' IDs in order. */
interface Group extends Omit<GroupProgress, "articles" | "read"> {
  members: string[]
}

/** The published groups (volumes) that have articles, newest first. */
async function publishedGroups(
  payload: Payload,
  config: ResolvedReadingConfig,
  req?: Partial<PayloadRequest>,
): Promise<Group[] | null> {
  if (!config.groups) return null
  const { slug, field, numberField } = config.groups
  const { docs } = await payload.find({
    collection: slug,
    where: { _status: { equals: "published" } },
    select: {
      title: true,
      slug: true,
      [field]: true,
      ...(numberField && { [numberField]: true }),
    } as never,
    sort: "-publishedAt",
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return (docs as unknown as Record<string, unknown>[]).flatMap((doc) => {
    const members = Array.isArray(doc[field])
      ? doc[field].map((member) => relationshipId(member as never)).filter((id) => id !== null)
      : []
    if (members.length === 0) return []
    const number = numberField ? doc[numberField] : null
    return [
      {
        title: String(doc.title ?? ""),
        href: docPath(slug, String(doc.slug)),
        number: typeof number === "number" ? number : null,
        members: members.map(String),
      },
    ]
  })
}

/** A reader's totals, how far they are through each volume, and what they read last. */
export async function readingTotals(
  payload: Payload,
  user: ReadingUser,
  config: ResolvedReadingConfig,
  now: number,
  req?: Partial<PayloadRequest>,
): Promise<MyReading> {
  const [reads, groups] = await Promise.all([
    readsBy(payload, user, req),
    publishedGroups(payload, config, req),
  ])
  const visits = visitsOf(user, VISITS_FIELD)

  const readIds = [...reads.keys()]
  const finished = (group: Group) => group.members.every((id) => reads.has(id))
  // `readIds` runs latest first, so a group's lowest place in it is its last read.
  const lastRead = (group: Group) => readIds.findIndex((id) => group.members.includes(id))
  const started = (groups ?? [])
    .map((group) => ({ group, place: lastRead(group) }))
    .filter(({ place }) => place !== -1)
    .sort((a, b) => a.place - b.place)
    .map(({ group }) => group)
  const listed = started.length
    ? started.slice(0, VOLUMES_LISTED)
    : (groups ?? []).slice(0, NEW_VOLUMES_LISTED)

  const current = started.find((group) => !finished(group))
  const unread = current?.members.filter((id) => !reads.has(id)) ?? []
  // Some of the latest may have been unpublished since.
  const latest = readIds.slice(0, RECENT_LISTED * 4)
  const articles = await publishedDocs(payload, config.articlesSlug, [...unread, ...latest], req)
  const next = unread.map((id) => articles.get(id)).find((article) => article !== undefined)

  return {
    articlesRead: reads.size,
    volumesRead: groups && groups.filter(finished).length,
    daysVisited: visits.daysVisited,
    currentStreak: streakAt(visits, now),
    longestStreak: visits.longestStreak,
    volumes:
      groups &&
      listed.map(({ members, ...group }) => ({
        ...group,
        articles: members.length,
        read: members.filter((id) => reads.has(id)).length,
      })),
    next:
      current && next
        ? { ...next, volume: { title: current.title, number: current.number } }
        : null,
    recent: latest
      .flatMap((id): (DocSummary & { readAt: string })[] => {
        const article = articles.get(id)
        return article ? [{ ...article, readAt: reads.get(id)! }] : []
      })
      .slice(0, RECENT_LISTED),
  }
}
