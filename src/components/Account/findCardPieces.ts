import type { Payload, PayloadRequest, Where } from "payload"

import { type CardPieces, PIECE_SETTINGS, toCardPieces } from "./cardPieces"

/** Published pieces as a card draws them, of those a reader may see. */
export async function findCardPieces(
  payload: Payload,
  where: Where,
  req?: PayloadRequest,
): Promise<CardPieces> {
  const { docs } = await payload.find({
    collection: "card-pieces",
    where,
    sort: "name",
    select: {
      ...(Object.fromEntries(PIECE_SETTINGS.map((name) => [name, true])) as Record<
        (typeof PIECE_SETTINGS)[number],
        true
      >),
      key: true,
      // With S3, the address is worked out from all four: an admin upload has its own folder.
      url: true,
      filename: true,
      prefix: true,
      _objectKey: true,
      width: true,
      height: true,
    },
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req,
  })
  return toCardPieces(docs)
}
