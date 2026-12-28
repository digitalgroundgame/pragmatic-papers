import type { SelectField, TextField } from "payload"

import { adminFieldLevel } from "@/access/fields"

/** The backgrounds any reader can put on their card, on the account page. */
export const OPEN_CARD_BACKGROUNDS = [
  "plain",
  "ruled",
  "graph",
  "newsprint",
  "banknote",
  "bookcloth",
] as const

/** The cards only the readers given one can use, by their names. */
export const SPECIAL_CARDS = {
  postmarked: "Postmarked",
  gilt: "Gilt",
  embossed: "Embossed",
  blueprint: "Blueprint",
  telegram: "Telegram",
  marbled: "Marbled",
} as const

export type SpecialCard = keyof typeof SPECIAL_CARDS
export type CardBackground = (typeof OPEN_CARD_BACKGROUNDS)[number] | SpecialCard

const specialCards = Object.keys(SPECIAL_CARDS) as SpecialCard[]

export const CARD_BACKGROUND_FIELD = "cardBackground"
export const SPECIAL_CARDS_FIELD = "specialCards"

export const isCardBackground = (value: unknown): value is CardBackground =>
  ([...OPEN_CARD_BACKGROUNDS, ...specialCards] as unknown[]).includes(value)

/** The backgrounds this user can pick: the open ones, and any special card they've been given. */
export function cardBackgroundsFor(user: Record<string, unknown>): CardBackground[] {
  const given = user[SPECIAL_CARDS_FIELD]
  return [
    ...OPEN_CARD_BACKGROUNDS,
    ...specialCards.filter((card) => Array.isArray(given) && given.includes(card)),
  ]
}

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

/**
 * Admins only, and nothing here says what a card was given for: one can be a thank-you for
 * something private.
 */
export const specialCardsField: SelectField = {
  name: SPECIAL_CARDS_FIELD,
  type: "select",
  hasMany: true,
  label: "Special cards",
  options: specialCards.map((value) => ({ value, label: SPECIAL_CARDS[value] })),
  access: { create: adminFieldLevel, read: adminFieldLevel, update: adminFieldLevel },
  admin: {
    position: "sidebar",
    description: "Extra backgrounds they can pick for their card on /account.",
  },
}
