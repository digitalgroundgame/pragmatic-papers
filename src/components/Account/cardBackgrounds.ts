import type { CSSProperties, FC } from "react"

import { type CardBackground, SPECIAL_CARDS } from "@/collections/Users/cardBackground"

import { Bookplate, Drafting, Postmark, PressedSeal, Seal, TelegramForm } from "./cardMarks"

export interface CardBackgroundLook {
  label: string
  /** The pattern's ink and the paper's tint, as classes. */
  ink: string
  tint: string
  /** The pattern, as a mask the ink shows through. */
  pattern?: CSSProperties
  /** What only a special card has. */
  special?: {
    /** Every special card looks the same in both of the site's themes, so it has its own. */
    theme: "theme-light" | "dark"
    /** The card's text colors on this paper, inline to win over the theme's own. */
    colors?: Record<`--${string}`, string>
    /** The totals' color, where it isn't the text's. */
    totals?: string
    /** A line printed inside the card's edge. */
    frame?: string
    Mark: FC<{ className?: string }>
    markColor?: string
    /** Keeps a long name clear of the mark. */
    room: string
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

/** A combed marble: rows of drawn-out points, as a comb drags the colors through each other. */
const combed = [
  [-36, 2.4],
  [-30, 0.8],
  [-18, 1.4],
  [-12, 0.7],
  [0, 2.4],
  [6, 0.8],
  [18, 1.4],
  [24, 0.7],
]
  .map(
    ([y, width]) =>
      `<path d="M0 ${y}c6 2 7 18 9 30c2-12 3-28 9-30c5 2 6 14 8 24c2-10 3-22 8-24" stroke-width="${width}"/>`,
  )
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
      theme: "theme-light",
      colors: { "--muted-foreground": "#3a3226" },
      Mark: Postmark,
      markColor: "text-[#263e60]",
      room: "sm:pr-60",
    },
  },
  gilt: {
    label: SPECIAL_CARDS.gilt,
    ink: "",
    tint: "bg-[#18382b]",
    special: {
      theme: "dark",
      colors: { "--card-foreground": "#f2ead6", "--muted-foreground": "#cfc7ae" },
      totals: "text-[#e6c67c]",
      frame: "border-[#c9a75a]",
      Mark: Seal,
      markColor: "text-[#d9b768]",
      room: "sm:pr-36",
    },
  },
  embossed: {
    label: SPECIAL_CARDS.embossed,
    ink: "",
    tint: "bg-[#f3eee2]",
    special: { theme: "theme-light", Mark: PressedSeal, room: "sm:pr-36" },
  },
  blueprint: {
    label: SPECIAL_CARDS.blueprint,
    ink: "bg-white/12",
    tint: "bg-[#1b4470]",
    pattern: tile(
      80,
      80,
      `<path d="M16.5 0v80M32.5 0v80M48.5 0v80M64.5 0v80M0 16.5h80M0 32.5h80M0 48.5h80M0 64.5h80" opacity=".5"/><path d="M.5 0v80M0 .5h80"/>`,
    ),
    special: {
      theme: "dark",
      colors: { "--card-foreground": "#f4f8fc", "--muted-foreground": "#cbdcee" },
      frame: "border-white/50",
      Mark: Drafting,
      markColor: "text-[#dbe8f5]",
      room: "sm:pr-44",
    },
  },
  telegram: {
    label: SPECIAL_CARDS.telegram,
    ink: "bg-[#7a3b1d]/15",
    tint: "bg-[#ecd58c]",
    pattern: tile(24, 32, `<path d="M0 31.5h24"/>`),
    special: {
      theme: "theme-light",
      colors: { "--muted-foreground": "#4a3a1c" },
      Mark: TelegramForm,
      markColor: "text-[#7d2a1a]",
      room: "sm:pr-52",
    },
  },
  marbled: {
    label: SPECIAL_CARDS.marbled,
    ink: "bg-[#d9a066]/30",
    tint: "bg-[#4b1a22]",
    pattern: tile(34, 36, combed),
    special: {
      theme: "dark",
      colors: { "--card-foreground": "#fbf3e6", "--muted-foreground": "#ecdcc8" },
      Mark: Bookplate,
      markColor: "text-[#4b1a22]",
      room: "sm:pr-36",
    },
  },
}
