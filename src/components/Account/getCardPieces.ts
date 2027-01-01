import { getPayloadClient } from "@/data/payload"

import type { CardPieces } from "./cardPieces"
import { findCardPieces } from "./findCardPieces"

/** The published pins. The rest of a card's pieces come with its design. */
export const getCardPieces = async (): Promise<CardPieces> =>
  findCardPieces(await getPayloadClient(), { kind: { equals: "pin" } })
