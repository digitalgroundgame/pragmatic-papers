import { getPayloadClient } from "@/data/payload"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"
import { pieceKeys } from "./cardDesign"
import { type CardPieces, PIECE_SETTINGS, toCardPieces } from "./cardPieces"

/** The published pieces the account page can show: those of the special cards, and every pin. */
export async function getCardPieces(): Promise<CardPieces> {
  const payload = await getPayloadClient()
  const designs = Object.values(CARD_BACKGROUND_LOOKS).flatMap(({ special }) => special ?? [])
  const { docs } = await payload.find({
    collection: "card-pieces",
    where: {
      or: [
        { kind: { equals: "pin" } },
        { key: { in: [...new Set(designs.flatMap(({ design }) => pieceKeys(design)))] } },
      ],
    },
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
  })
  return toCardPieces(docs)
}
