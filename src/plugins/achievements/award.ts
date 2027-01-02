import {
  type CollectionSlug,
  commitTransaction,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
  type Where,
} from "payload"

import { markSeeded, seedOnce, wasSeeded } from "@/utilities/seedOnce"

import { ACHIEVEMENTS_SLUG, AWARDING, AWARDS_SLUG } from "./constants"
import { relationId } from "./evaluate"
import { earnedByReading, loadFacts, loadReads, READING_RULE_KEYS } from "./reading/earned"
import { starterAchievements } from "./rules"
import type {
  AchievementDoc,
  AchievementRow,
  AchievementUser,
  ResolvedAchievementsConfig,
} from "./types"

const countRows = async (payload: Payload, where: Where, req?: PayloadRequest): Promise<number> =>
  (
    await payload.count({
      collection: AWARDS_SLUG as CollectionSlug,
      where,
      overrideAccess: true,
      req,
    })
  ).totalDocs

const createAward = (
  payload: Payload,
  achievementId: number | string,
  userId: number | string,
  req?: PayloadRequest,
  earnedAt = new Date().toISOString(),
) =>
  payload.create({
    collection: AWARDS_SLUG as CollectionSlug,
    data: {
      user: userId,
      achievement: achievementId,
      earnedAt,
    } as never,
    overrideAccess: true,
    context: { [AWARDING]: true },
    req,
  })

/** The achievements earned by any of these rules. */
export async function achievementsWith(
  rules: string[],
  payload: Payload,
  req?: PayloadRequest,
): Promise<AchievementDoc[]> {
  const { docs } = await payload.find({
    collection: ACHIEVEMENTS_SLUG as CollectionSlug,
    where: { rule: { in: rules } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs as unknown as AchievementDoc[]
}

/**
 * Awards a `firstMembers` achievement to one account, if it hasn't a row for it yet and fewer
 * than the limit have been awarded. Revoked rows, and rows whose account was deleted, still
 * count, so it never passes down to a later member: an account's place is fixed when it's
 * made. Returns whether it awarded one.
 */
export async function awardFirstMember(
  payload: Payload,
  achievement: AchievementDoc,
  userId: number | string,
  req?: PayloadRequest,
): Promise<boolean> {
  const mine = { achievement: { equals: achievement.id } }
  const already = await countRows(payload, { and: [{ user: { equals: userId } }, mine] }, req)
  if (already > 0) return false
  if ((await countRows(payload, mine, req)) >= (achievement.limit ?? 0)) return false
  await createAward(payload, achievement.id, userId, req)
  return true
}

const awardsOf = async (
  payload: Payload,
  where: Where,
  req?: PayloadRequest,
): Promise<AchievementRow[]> =>
  (
    await payload.find({
      collection: AWARDS_SLUG as CollectionSlug,
      where,
      select: { user: true, achievement: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
  ).docs as unknown as AchievementRow[]

/**
 * Awards what a reader has just earned by reading, unless they have a row for it. Two tabs
 * finishing at once both try: the unique index keeps one.
 */
export async function awardReading(
  payload: Payload,
  userId: number | string,
  config: ResolvedAchievementsConfig,
  req?: PayloadRequest,
): Promise<void> {
  try {
    const rows = await awardsOf(payload, { user: { equals: userId } }, req)
    const had = new Set(rows.map((row) => relationId(row.achievement)))
    const open = (await achievementsWith(READING_RULE_KEYS, payload, req)).filter(
      ({ id }) => !had.has(String(id)),
    )
    if (open.length === 0) return
    const reads = (await loadReads(payload, userId, req)).get(String(userId)) ?? []
    const rules = open.map(({ rule }) => rule)
    const facts = await loadFacts(payload, config.reading, rules, reads, req)
    for (const { id, rule } of open) {
      if (earnedByReading(rule, reads, facts) === null) continue
      try {
        await createAward(payload, id, userId, req)
      } catch (err) {
        payload.logger.error({ err, userId, achievement: id }, "Awarding for reading failed")
      }
    }
  } catch (err) {
    payload.logger.error({ err, userId }, "Awarding for reading failed")
  }
}

/**
 * Awards `firstComment` achievements to someone who has commented, unless they have a row for it.
 * It has a transaction of its own, never the comment's: Payload would roll the comment back with
 * an award that failed.
 */
export async function awardFirstComment(
  payload: Payload,
  userId: number | string,
  earnedAt: string,
  { usersSlug, firstCommentField }: ResolvedAchievementsConfig,
): Promise<void> {
  const req = { payload } as PayloadRequest
  try {
    const rows = await awardsOf(payload, { user: { equals: userId } })
    const had = new Set(rows.map((row) => relationId(row.achievement)))
    const open = (await achievementsWith(["firstComment"], payload)).filter(
      ({ id }) => !had.has(String(id)),
    )
    if (open.length === 0) return
    await initTransaction(req)
    for (const { id } of open) await createAward(payload, id, userId, req, earnedAt)
    // The insert waited for the comment's save to end. If that was rolled back, there's no comment.
    const user = await payload.findByID({
      collection: usersSlug,
      id: userId,
      select: { [firstCommentField]: true } as never,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
      req,
    })
    if ((user as AchievementUser | null)?.[firstCommentField]) await commitTransaction(req)
    else await killTransaction(req)
  } catch (err) {
    await killTransaction(req)
    payload.logger.error({ err, userId }, "Awarding a first comment failed")
  }
}

/** When each reader earned an achievement about reading, by user ID, for those who have. */
async function earnedReading(
  payload: Payload,
  { rule }: AchievementDoc,
  config: ResolvedAchievementsConfig,
  req?: PayloadRequest,
): Promise<[user: string, earnedAt: string][]> {
  const readers = await loadReads(payload, null, req)
  const facts = await loadFacts(payload, config.reading, [rule], [...readers.values()].flat(), req)
  return [...readers].flatMap(([user, reads]) => {
    const earnedAt = earnedByReading(rule, reads, facts)
    return earnedAt ? [[user, earnedAt]] : []
  })
}

/** When each account first commented, by user ID, for those who have. */
async function firstComments(
  payload: Payload,
  { usersSlug, firstCommentField }: ResolvedAchievementsConfig,
  req?: PayloadRequest,
): Promise<[user: string, earnedAt: string][]> {
  if (!firstCommentField) return []
  const { docs } = await payload.find({
    collection: usersSlug,
    where: { [firstCommentField]: { exists: true } },
    select: { [firstCommentField]: true } as never,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return (docs as unknown as AchievementUser[]).flatMap((user) => {
    const at = user[firstCommentField]
    return typeof at === "string" ? [[String(user.id), at]] : []
  })
}

/** Awards an achievement to everyone who earned it before it was made, dated by when they did. */
async function fillEarned(
  payload: Payload,
  achievement: AchievementDoc,
  earned: [user: string, earnedAt: string][],
  req?: PayloadRequest,
): Promise<number> {
  const rows = await awardsOf(payload, { achievement: { equals: achievement.id } }, req)
  const holders = new Set(rows.map((row) => relationId(row.user)))
  const due = earned.filter(([user]) => !holders.has(user))
  for (const [user, earnedAt] of due) {
    await createAward(payload, achievement.id, Number(user), req, earnedAt)
  }
  return due.length
}

const PAGE = 500

/**
 * Awards a `firstMembers` achievement to the member accounts that should have it and don't, in
 * sign-up order, until it reaches its limit: when it's created, when its limit is raised, and
 * for one seeded on a site that already has members. From then on each new member is awarded
 * as their account is made. Returns how many it awarded.
 */
export async function fillFirstMembers(
  payload: Payload,
  achievement: AchievementDoc,
  config: ResolvedAchievementsConfig,
  req?: PayloadRequest,
): Promise<number> {
  const limit = achievement.limit ?? 0
  const { docs: rows } = await payload.find({
    collection: AWARDS_SLUG as CollectionSlug,
    where: { achievement: { equals: achievement.id } },
    depth: 0,
    pagination: false,
    select: { user: true },
    overrideAccess: true,
    req,
  })
  const holders = new Set((rows as unknown as AchievementRow[]).map((row) => relationId(row.user)))
  let total = rows.length
  let awarded = 0
  for (let page = 1; total < limit; page++) {
    const { docs, hasNextPage } = await payload.find({
      collection: config.usersSlug,
      sort: "createdAt",
      depth: 0,
      limit: PAGE,
      page,
      select: Object.fromEntries(config.userFields.map((field) => [field, true])),
      overrideAccess: true,
      req,
    })
    for (const user of docs as unknown as AchievementUser[]) {
      if (total >= limit) break
      if (!config.isMember(user) || holders.has(String(user.id))) continue
      await createAward(payload, achievement.id, user.id, req)
      awarded++
      total++
    }
    if (!hasNextPage) break
  }
  return awarded
}

const FILLED_RULES = ["firstMembers", "firstComment", ...READING_RULE_KEYS]

/** Whether an achievement goes to accounts a site already has when it's made. */
export const isFilled = ({ rule }: AchievementDoc): boolean => FILLED_RULES.includes(rule)

/** Awards an achievement to the accounts that earned it before it was made. */
export async function fillAchievement(
  payload: Payload,
  achievement: AchievementDoc,
  config: ResolvedAchievementsConfig,
  req?: PayloadRequest,
): Promise<void> {
  const awarded =
    achievement.rule === "firstMembers"
      ? await fillFirstMembers(payload, achievement, config, req)
      : await fillEarned(
          payload,
          achievement,
          achievement.rule === "firstComment"
            ? await firstComments(payload, config, req)
            : await earnedReading(payload, achievement, config, req),
          req,
        )
  if (awarded) {
    payload.logger.info({ achievement: achievement.name, awarded }, "Awarded to existing members")
  }
}

/**
 * Records that an achievement has been filled from the site's existing members, so
 * a deploy fills each one once (`seedAchievements`). Awards an admin deletes afterwards aren't
 * filled again.
 */
export const markFilled = (payload: Payload, achievement: AchievementDoc): Promise<void> =>
  markSeeded(payload, AWARDS_SLUG, `filled-${achievement.id}`)

const wasFilled = (payload: Payload, achievement: AchievementDoc): Promise<boolean> =>
  wasSeeded(payload, AWARDS_SLUG, `filled-${achievement.id}`)

/**
 * Creates the achievements a site starts with (`starterAchievements`), each once per site: one
 * an editor deletes stays deleted. Then fills, once each, the achievements (`isFilled`) that
 * haven't been filled from the site's existing members: one made before fills were recorded, or
 * by a deploy whose fill missed them. Returns the names it created.
 */
export async function seedAchievements(
  payload: Payload,
  config: ResolvedAchievementsConfig,
): Promise<string[]> {
  if (config.disabled) return []
  const created: string[] = []
  for (const { key, ...data } of starterAchievements(config)) {
    const outcome = await seedOnce(payload, ACHIEVEMENTS_SLUG, key, {
      // A site that already has one by name and rule (made before seeding was recorded) counts
      // as seeded too, and it takes the key. Only one deploy seeds each database, so nothing
      // else races this.
      exists: async () => {
        const {
          docs: [existing],
        } = await payload.find({
          collection: ACHIEVEMENTS_SLUG as CollectionSlug,
          where: { and: [{ name: { equals: data.name } }, { rule: { equals: data.rule } }] },
          sort: "createdAt",
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        if (!existing) return false
        if (!(existing as unknown as AchievementDoc).key) {
          await payload.update({
            collection: ACHIEVEMENTS_SLUG as CollectionSlug,
            id: existing.id,
            data: { key } as never,
            overrideAccess: true,
          })
        }
        return true
      },
      create: () =>
        payload.create({
          collection: ACHIEVEMENTS_SLUG as CollectionSlug,
          data: { ...data, key } as never,
          overrideAccess: true,
        }),
    })
    if (outcome === "created") created.push(data.name)
  }
  for (const achievement of await achievementsWith(FILLED_RULES, payload)) {
    if (await wasFilled(payload, achievement)) continue
    await fillAchievement(payload, achievement, config)
    await markFilled(payload, achievement)
  }
  return created
}
