import type { PayloadRequest } from "payload"

import { findCardPieces } from "@/components/Account/findCardPieces"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { AchievementReward } from "@/plugins/achievements/types"
import { relationshipId } from "@/utilities/relationships"

/** "Stamp: First edition", as the admin lists it, reads "First edition stamp" in a sentence. */
function nameInASentence(name: string): string {
  const [, kind, rest] = /^(Stamp|Ink|Sticker|Label): (?:The )?(.+)$/.exec(name) ?? []
  return kind && rest ? `${rest} ${kind === "Ink" ? "ink stamp" : kind.toLowerCase()}` : name
}

/**
 * The first card piece each of these achievements gives, of those that are out. None while
 * readers have no cards to put them on.
 */
export async function rewardsOf(
  achievements: (number | string)[],
  req: PayloadRequest,
): Promise<Map<string, AchievementReward>> {
  const rewards = new Map<string, AchievementReward>()
  if (!achievements.length) return rewards
  if (!(await experimentOn({ payload: req.payload, req }, "cardDesigner"))) return rewards
  const { docs } = await req.payload.find({
    collection: "achievements",
    where: { id: { in: achievements } },
    select: { gives: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  for (const { id, gives } of docs) {
    const ids = (gives ?? []).flatMap((piece) => relationshipId(piece) ?? [])
    if (!ids.length) continue
    const pieces = await findCardPieces(
      req.payload,
      { and: [{ id: { in: ids } }, { availability: { not_equals: "unreleased" } }] },
      req,
    )
    const piece = Object.values(pieces)[0]
    if (piece)
      rewards.set(String(id), { name: nameInASentence(piece.name), image: piece.image.src })
  }
  return rewards
}
