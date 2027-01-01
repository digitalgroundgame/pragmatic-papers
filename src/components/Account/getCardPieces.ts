import { getPayloadClient } from "@/data/payload"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"
import { pieceKeys } from "./cardDesign"
import type { CardPieces } from "./cardPieces"
import { findCardPieces } from "./findCardPieces"

/** The published pieces the account page can show: those of the special cards, and every pin. */
export async function getCardPieces(): Promise<CardPieces> {
  const designs = Object.values(CARD_BACKGROUND_LOOKS).flatMap(({ special }) => special ?? [])
  return findCardPieces(await getPayloadClient(), {
    or: [
      { kind: { equals: "pin" } },
      { key: { in: [...new Set(designs.flatMap(({ design }) => pieceKeys(design)))] } },
    ],
  })
}
