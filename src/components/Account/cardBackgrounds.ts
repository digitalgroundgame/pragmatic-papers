import type { CSSProperties, FC } from "react"

import { type CardBackground, SPECIAL_CARDS } from "@/collections/Users/cardBackground"

import type { CardDesign } from "./cardDesign"
import { Postmark, PressedSeal, Seal } from "./cardMarks"

export interface CardBackgroundLook {
  label: string
  /** The pattern's ink and the paper's tint, as classes. */
  ink: string
  tint: string
  /** The pattern, as a mask the ink shows through. */
  pattern?: CSSProperties
  /** What only a special card has. */
  special?: {
    /** The layers it's made of, on the full-size card. The picker's small swatches keep the
     * drawn versions below. */
    design: CardDesign
    /** A line printed inside the card's edge. */
    frame?: string
    Mark: FC<{ className?: string }>
    markColor?: string
  }
}

const tile = (size: number, height: number, shapes: string): CSSProperties => ({
  maskImage: `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" fill="none" stroke="#000">${shapes}</svg>`,
  )}")`,
  maskSize: `${size}px ${height}px`,
})

/** Fine wavy lines, as on a banknote. The first and last run over the tile's edges into the next. */
const waves = [-10, -5, 0, 5, 10, 15, 20]
  .map((y) => `<path d="M-20 ${y + 5}q10-10 20 0t20 0t20 0t20 0" stroke-width=".8"/>`)
  .join("")

/** How each background looks. The tints stay faint, so the card's text keeps its contrast. */
export const CARD_BACKGROUND_LOOKS: Record<CardBackground, CardBackgroundLook> = {
  plain: { label: "Plain", ink: "", tint: "" },
  ruled: {
    label: "Ruled",
    ink: "bg-sky-700/25 dark:bg-sky-300/20",
    tint: "bg-sky-500/5",
    pattern: tile(24, 24, `<path d="M0 23.5h24"/>`),
  },
  graph: {
    label: "Graph paper",
    ink: "bg-emerald-700/20 dark:bg-emerald-300/15",
    tint: "bg-emerald-500/5",
    pattern: tile(16, 16, `<path d="M0 15.5h16M15.5 0v16"/>`),
  },
  newsprint: {
    label: "Newsprint",
    ink: "bg-foreground/15",
    tint: "bg-stone-500/10",
    pattern: tile(
      8,
      8,
      `<g fill="#000" stroke="none"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="6" r="1"/></g>`,
    ),
  },
  banknote: {
    label: "Banknote",
    ink: "bg-teal-700/30 dark:bg-teal-300/20",
    tint: "bg-teal-500/5",
    pattern: tile(40, 20, waves),
  },
  bookcloth: {
    label: "Bookcloth",
    ink: "bg-violet-700/20 dark:bg-violet-300/15",
    tint: "bg-violet-500/8",
    pattern: tile(12, 12, `<path d="M0 0l6 6l6-6M0 6l6 6l6-6" stroke-width="1.2"/>`),
  },
  postmarked: {
    label: SPECIAL_CARDS.postmarked,
    ink: "",
    tint: "bg-[#d2aa74]",
    special: {
      design: { paper: "kraft", perforation: "pinholes", marks: ["postmark"] },
      Mark: Postmark,
      markColor: "text-[#263e60]",
    },
  },
  gilt: {
    label: SPECIAL_CARDS.gilt,
    ink: "",
    tint: "bg-[#18382b]",
    special: {
      design: { paper: "cloth", trim: "gold", perforation: "pinholes", marks: ["goldSeal"] },
      frame: "border-[#c9a75a]",
      Mark: Seal,
      markColor: "text-[#d9b768]",
    },
  },
  embossed: {
    label: SPECIAL_CARDS.embossed,
    ink: "",
    tint: "bg-[#f3eee2]",
    special: {
      design: { paper: "cream", perforation: "pinholes", marks: ["embossedSeal"] },
      Mark: PressedSeal,
    },
  },
  engraved: {
    label: SPECIAL_CARDS.engraved,
    ink: "bg-[#3c7c7a]/45",
    tint: "bg-[#dfe8da]",
    pattern: tile(40, 20, waves),
    special: {
      design: { paper: "banknote", marks: ["goldSeal"] },
      Mark: Seal,
      markColor: "text-[#8a6a1f]",
    },
  },
}
