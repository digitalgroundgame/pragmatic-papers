import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload"

import { revalidateForReaders } from "@/hooks/revalidateForReaders"
import type { CardPiece } from "@/payload-types"

// The account page carries the pieces its cards can show.
const CARDS = { paths: ["/account"] }

export const revalidateCards: CollectionAfterChangeHook<CardPiece> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate)
    revalidateForReaders(payload.logger, `card piece ${doc.key} changed`, CARDS)
  return doc
}

export const revalidateCardsDelete: CollectionAfterDeleteHook<CardPiece> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate)
    revalidateForReaders(payload.logger, `card piece ${doc.key} deleted`, CARDS)
  return doc
}
