import type { Field, FieldHook, PayloadRequest, Where } from "payload"

import { RULES } from "@/plugins/achievements/rules"
import type { AwardChange } from "@/plugins/achievements/types"
import type { Achievement, CardPiece, User } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

/** Marks a piece that went with its achievement, so it comes back with it too. */
export const ACHIEVEMENT_REVOKED = "The achievement it came with was revoked."

const idsOf = (pieces: Achievement["gives"]): CardPiece["id"][] =>
  (pieces ?? []).flatMap((piece) => relationshipId(piece) ?? [])

/** Gives each of these readers the pieces this achievement hasn't already given them. */
async function givePieces(
  req: PayloadRequest,
  achievement: Achievement["id"],
  pieces: CardPiece["id"][],
  users: User["id"][],
  givenAt?: string | null,
): Promise<void> {
  if (!pieces.length || !users.length) return
  const { docs } = await req.payload.find({
    collection: "owned-pieces",
    where: {
      and: [
        { achievement: { equals: achievement } },
        { user: { in: users } },
        { piece: { in: pieces } },
      ],
    },
    select: { user: true, piece: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const had = new Set(docs.map((row) => `${relationshipId(row.user)} ${relationshipId(row.piece)}`))
  for (const user of users) {
    for (const piece of pieces) {
      if (had.has(`${user} ${piece}`)) continue
      await req.payload.create({
        collection: "owned-pieces",
        data: { user, piece, achievement, source: "earned", givenAt: givenAt ?? undefined },
        depth: 0,
        overrideAccess: true,
        req,
      })
    }
  }
}

async function setRevoked(req: PayloadRequest, where: Where, revoked: boolean): Promise<void> {
  const { docs } = await req.payload.find({
    collection: "owned-pieces",
    where,
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  // One at a time: an update with a `where` reports what failed instead of throwing it.
  for (const { id } of docs) {
    await req.payload.update({
      collection: "owned-pieces",
      id,
      data: revoked ? { revoked, revokedReason: ACHIEVEMENT_REVOKED } : { revoked },
      depth: 0,
      overrideAccess: true,
      req,
    })
  }
}

/** The pieces an achievement gives come and go with it. One an admin took back stays taken back. */
export async function followAward({
  req,
  user: userId,
  achievement: achievementId,
  held,
  earnedAt,
}: AwardChange): Promise<void> {
  const [user, achievement] = [Number(userId), Number(achievementId)]
  const theirs: Where[] = [{ user: { equals: user } }, { achievement: { equals: achievement } }]
  if (!held) {
    await setRevoked(req, { and: [...theirs, { revoked: { not_equals: true } }] }, true)
    return
  }
  const reason = { revokedReason: { equals: ACHIEVEMENT_REVOKED } }
  await setRevoked(req, { and: [...theirs, { revoked: { equals: true } }, reason] }, false)
  const doc = await req.payload.findByID({
    collection: "achievements",
    id: achievement,
    select: { gives: true },
    depth: 0,
    overrideAccess: true,
    req,
  })
  await givePieces(req, achievement, idsOf(doc.gives), [user], earnedAt)
}

/** A piece added to an achievement goes to everyone who already has it. */
export const giveToHolders: FieldHook<Achievement, Achievement["gives"]> = async ({
  value,
  previousValue,
  originalDoc,
  operation,
  req,
}) => {
  const before = idsOf(previousValue)
  const added = idsOf(value).filter((id) => !before.includes(id))
  if (operation !== "update" || !originalDoc || !added.length) return value
  const { docs } = await req.payload.find({
    collection: "awards",
    where: {
      and: [
        { achievement: { equals: originalDoc.id } },
        { revoked: { not_equals: true } },
        { user: { exists: true } },
      ],
    },
    select: { user: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const holders = docs.flatMap(({ user }) => relationshipId(user) ?? [])
  await givePieces(req, originalDoc.id, added, holders)
  return value
}

/** On achievements: the card pieces readers get with one. */
export const givesField: Field = {
  name: "gives",
  label: "Card pieces it gives",
  type: "relationship",
  relationTo: "card-pieces",
  hasMany: true,
  filterOptions: { kind: { not_equals: "pin" } },
  hooks: { afterChange: [giveToHolders] },
  admin: {
    // An achievement worked out from the account has no moment when it's given.
    condition: (data) => RULES.find(({ key }) => key === data?.rule)?.source !== "account",
    description:
      "Readers who have it can use these on their card, unless a piece is Not out yet. One you add goes to everyone who already has the achievement; one you remove stays with those who got it.",
  },
}
