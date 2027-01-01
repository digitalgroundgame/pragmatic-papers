import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import { READS_SLUG, VISITS_FIELD } from "./constants"
import { afterVisit, visitsOf } from "./days"
import type { ReadDetails, ReadingUser, ResolvedReadingConfig } from "./types"

/**
 * Counts a visit on `day`, the reader's calendar day. A second visit the same day changes
 * nothing, so this writes at most once a day per reader. It writes straight to the database:
 * through `payload.update` it would run the users collection's hooks, which revalidate pages,
 * on every reader's first visit of the day.
 */
export async function recordVisit(
  payload: Payload,
  user: ReadingUser,
  day: string,
  config: ResolvedReadingConfig,
  req?: Partial<PayloadRequest>,
): Promise<boolean> {
  const next = afterVisit(visitsOf(user, VISITS_FIELD), day)
  if (!next) return false
  await payload.db.updateOne({
    collection: config.usersSlug,
    id: user.id,
    data: { [VISITS_FIELD]: next },
    returning: false,
    req,
  })
  return true
}

/** Whether `id` is a published article. */
async function isPublished(
  payload: Payload,
  id: number | string,
  config: ResolvedReadingConfig,
  req?: Partial<PayloadRequest>,
): Promise<boolean> {
  const { totalDocs } = await payload.count({
    collection: config.articlesSlug,
    where: { and: [{ id: { equals: id } }, { _status: { equals: "published" } }] },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

interface ReadRow {
  id: number | string
  finishedAt?: string | null
  listenedAt?: string | null
}

async function findRead(
  payload: Payload,
  user: ReadingUser,
  article: number | string,
  req?: Partial<PayloadRequest>,
): Promise<ReadRow | undefined> {
  const { docs } = await payload.find({
    collection: READS_SLUG as CollectionSlug,
    where: { and: [{ user: { equals: user.id } }, { article: { equals: article } }] },
    select: { finishedAt: true, listenedAt: true } as never,
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs[0] as unknown as ReadRow | undefined
}

/** Adds to a read the first time its article was finished and heard. */
async function addToRead(
  payload: Payload,
  row: ReadRow,
  { finished, listened }: ReadDetails,
  now: string,
  req?: Partial<PayloadRequest>,
): Promise<void> {
  const data = {
    ...(finished && !row.finishedAt && { finishedAt: now }),
    ...(listened && !row.listenedAt && { listenedAt: now }),
  }
  if (Object.keys(data).length === 0) return
  // `payload.update` writes the whole row back, so of two reports at once one would be lost.
  await payload.db.updateOne({
    collection: READS_SLUG as CollectionSlug,
    id: row.id,
    data,
    returning: false,
    req,
  })
}

/**
 * Records that `user` read `article`, once: its day and hour are the first read's, and a later
 * one only adds that they've since finished or heard it. Only published articles count, so a
 * draft preview never does. True when it made a new row.
 */
export async function recordRead(
  payload: Payload,
  user: ReadingUser,
  article: number | string,
  details: ReadDetails,
  config: ResolvedReadingConfig,
  req?: Partial<PayloadRequest>,
): Promise<boolean> {
  if (!(await isPublished(payload, article, config, req))) return false
  const now = new Date().toISOString()
  const existing = await findRead(payload, user, article, req)
  if (existing) {
    await addToRead(payload, existing, details, now, req)
    return false
  }
  try {
    await payload.create({
      collection: READS_SLUG as CollectionSlug,
      data: {
        user: user.id,
        article,
        readAt: now,
        readOn: details.day,
        readHour: details.hour,
        finishedAt: details.finished ? now : null,
        listenedAt: details.listened ? now : null,
      } as never,
      overrideAccess: true,
      depth: 0,
      req,
    })
    return true
  } catch (err) {
    // Two reports of the same article at once: the unique index keeps one row.
    const made = await findRead(payload, user, article, req)
    if (!made) throw err
    await addToRead(payload, made, details, now, req)
    return false
  }
}
