import type { CollectionAfterChangeHook, Payload, PayloadRequest } from "payload"

import type { CardPiece } from "@/payload-types"
import { seedOnce } from "@/utilities/seedOnce"

/** What each starter achievement gives until an editor chooses otherwise, by their keys. */
export const DEFAULT_REWARDS: Readonly<Record<string, string>> = {
  vouched: "gold-seal",
  "early-member": "wax-seal-orange",
  "first-article": "embossed-seal",
  listener: "ink-telegram",
  "first-comment": "ink-first-comment",
  "cover-to-cover": "stamp-first-edition",
  explorer: "ink-well-read",
}

/**
 * Sets each starter achievement's piece, once per site. A site can have its achievements before
 * its pieces are published, so one that's missing either is left for the next call.
 */
export async function setDefaultRewards(payload: Payload, req?: PayloadRequest): Promise<void> {
  for (const [achievementKey, pieceKey] of Object.entries(DEFAULT_REWARDS)) {
    const achievements = await payload.find({
      collection: "achievements",
      where: { key: { equals: achievementKey } },
      select: { gives: true },
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const pieces = await payload.find({
      collection: "card-pieces",
      where: { key: { equals: pieceKey } },
      select: {},
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
    })
    const achievement = achievements.docs[0]
    const piece = pieces.docs[0]
    if (!achievement || !piece) continue
    await seedOnce(payload, "achievement-rewards", achievementKey, {
      exists: () => Promise.resolve(Boolean(achievement.gives?.length)),
      create: () =>
        payload.update({
          collection: "achievements",
          id: achievement.id,
          data: { gives: [piece.id] },
          depth: 0,
          overrideAccess: true,
          req,
        }),
    })
  }
}

export const setRewardsOnPublish: CollectionAfterChangeHook<CardPiece> = async ({
  doc,
  operation,
  req,
}) => {
  if (operation === "create" && Object.values(DEFAULT_REWARDS).includes(doc.key))
    await setDefaultRewards(req.payload, req)
  return doc
}
