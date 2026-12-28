import type { TextField } from "payload"

/** The backgrounds a reader can put on their card, on the account page. */
export const CARD_BACKGROUNDS = [
  "plain",
  "ruled",
  "graph",
  "newsprint",
  "banknote",
  "bookcloth",
] as const

export type CardBackground = (typeof CARD_BACKGROUNDS)[number]

export const CARD_BACKGROUND_FIELD = "cardBackground"

export const isCardBackground = (value: unknown): value is CardBackground =>
  (CARD_BACKGROUNDS as readonly unknown[]).includes(value)

/**
 * The background each user picked. Text rather than a select, so a new background needs no
 * migration. Only the account page's endpoint reads and sets it.
 */
export const cardBackgroundField: TextField = {
  name: CARD_BACKGROUND_FIELD,
  type: "text",
  access: { create: () => false, read: () => false, update: () => false },
  admin: { hidden: true },
}
