import {
  CARD_INKS,
  type CardDesign,
  type CardInkName,
  INITIALS_COLORS,
  type InitialsColorName,
  MOST_MARKS,
} from "@/components/Account/cardDesign"
import type { PublishedPiece } from "@/components/Account/cardPieces"
import { isCardStat, STATS_SHOWN } from "@/components/Account/cardStats"
import { isRecord } from "@/utilities/isRecord"

import { validateKey } from "../CardPieces"

/** What a reader puts together: pieces by their keys in the Cards collection, and what it says about them. */
export type SavedDesign = Pick<
  CardDesign,
  "paper" | "trim" | "corners" | "perforation" | "marks" | "inks" | "photo" | "stats" | "hiddenPins"
>

const isKey = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 80 && validateKey(value) === true

const isInk = (value: unknown): value is CardInkName =>
  typeof value === "string" && Object.hasOwn(CARD_INKS, value)

const isInitialsColor = (value: unknown): value is InitialsColorName =>
  typeof value === "string" && Object.hasOwn(INITIALS_COLORS, value)

const isAchievement = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value)

const MOST_HIDDEN = 200

/** What it says about the reader, or null when that isn't something a card can say. */
function parseDetails({
  photo,
  stats,
  hiddenPins,
}: Record<string, unknown>): Pick<SavedDesign, "photo" | "stats" | "hiddenPins"> | null {
  const details: Pick<SavedDesign, "photo" | "stats" | "hiddenPins"> = {}
  if (photo !== undefined && photo !== null) {
    if (!isInitialsColor(photo)) return null
    details.photo = photo
  }
  if (stats !== undefined && stats !== null) {
    if (!Array.isArray(stats) || !stats.every(isCardStat)) return null
    if (stats.length > STATS_SHOWN || new Set(stats).size < stats.length) return null
    details.stats = stats
  }
  if (hiddenPins !== undefined && hiddenPins !== null) {
    if (!Array.isArray(hiddenPins) || hiddenPins.length > MOST_HIDDEN) return null
    if (!hiddenPins.every(isAchievement)) return null
    details.hiddenPins = hiddenPins
  }
  return details
}

/** The design in a request or a saved row, with nothing else that came along. Null when it isn't one. */
export function parseDesign(input: unknown): SavedDesign | null {
  if (!isRecord(input) || !isKey(input.paper)) return null
  const design: SavedDesign = { paper: input.paper }
  for (const kind of ["trim", "corners", "perforation"] as const) {
    const key = input[kind]
    if (key === undefined || key === null) continue
    if (!isKey(key)) return null
    design[kind] = key
  }
  const marks = input.marks ?? []
  if (!Array.isArray(marks) || marks.length > MOST_MARKS || !marks.every(isKey)) return null
  design.marks = [...new Set(marks)]
  const inks = input.inks ?? {}
  if (!isRecord(inks)) return null
  const struck: [string, CardInkName][] = []
  for (const [mark, ink] of Object.entries(inks)) {
    if (!isInk(ink)) return null
    if (design.marks.includes(mark)) struck.push([mark, ink])
  }
  design.inks = Object.fromEntries(struck)
  const details = parseDetails(input)
  return details && { ...design, ...details }
}

/** Every piece a design names, with the kind it has to be. */
const piecesOf = ({
  paper,
  trim,
  corners,
  perforation,
  marks = [],
}: SavedDesign): (readonly [PublishedPiece["kind"], string])[] => [
  ["paper", paper],
  ...(trim ? ([["trim", trim]] as const) : []),
  ...(corners ? ([["corners", corners]] as const) : []),
  ...(perforation ? ([["perforation", perforation]] as const) : []),
  ...marks.map((mark) => ["mark", mark] as const),
]

export const keysOf = (design: SavedDesign): string[] => piecesOf(design).map(([, key]) => key)

type Usable = Partial<Record<string, Pick<PublishedPiece, "kind">>>

export const canUse = (design: SavedDesign, usable: Usable): boolean =>
  piecesOf(design).every(([kind, key]) => usable[key]?.kind === kind)

/** A saved design without the pieces it can't use any more. Null once its paper is one of them. */
export function withoutUnusable(design: SavedDesign, usable: Usable): SavedDesign | null {
  const has = (kind: PublishedPiece["kind"], key: string | undefined) =>
    key !== undefined && usable[key]?.kind === kind
  if (!has("paper", design.paper)) return null
  const { trim, corners, perforation, marks = [] } = design
  return {
    ...design,
    trim: has("trim", trim) ? trim : undefined,
    corners: has("corners", corners) ? corners : undefined,
    perforation: has("perforation", perforation) ? perforation : undefined,
    marks: marks.filter((mark) => has("mark", mark)),
  }
}
