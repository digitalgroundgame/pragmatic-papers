import type { HeldAchievement } from "@/plugins/achievements"

import { type CardPieces, pieceFor } from "./cardPieces"

/** The enamel pins, each `pin-<name>.webp`. */
export const PINS = [
  "medal",
  "mail",
  "check",
  "award",
  "article",
  "volume",
  "comment",
  "moon",
  "listen",
] as const

export type PinName = (typeof PINS)[number]

/** By the key of a starter achievement, then of ones that only Storybook has so far. */
const PIN_OF: Record<string, PinName> = {
  "early-member": "medal",
  verified: "mail",
  vouched: "check",
  "first-article": "article",
  "cover-to-cover": "volume",
  "first-comment": "comment",
  "night-owl": "moon",
  listener: "listen",
}

/** One that editors add has no key, and gets the rosette until it has a pin of its own. */
export const pinOf = (key: string | null): PinName =>
  key && Object.hasOwn(PIN_OF, key) ? PIN_OF[key]! : "award"

/** The picture of an achievement's pin: the published one, or the site's own copy. */
export function pinPicture(key: string | null, pieces?: CardPieces): string {
  const pin = `pin-${pinOf(key)}`
  return pieceFor(pieces, "pin", pin)?.image.src ?? `/cards/${pin}.webp`
}

/** The achievements on a card's front: all but the ones its reader left off, unless that's all of them. */
export function pinsShown(held: HeldAchievement[], hidden: string[] = []): HeldAchievement[] {
  const shown = held.filter(({ key }) => !hidden.includes(key))
  return shown.length ? shown : held
}
