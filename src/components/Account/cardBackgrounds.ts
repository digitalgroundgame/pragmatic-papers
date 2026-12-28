import type { CSSProperties, FC } from "react"

import { type CardBackground, SPECIAL_CARDS } from "@/collections/Users/cardBackground"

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
    /** Rendered pictures for the full-size card, at twice their CSS size: a paper that repeats
     * every 380px, a frame sliced as a border image, and a mark with a clear background. The
     * picker's small swatches keep the drawn versions above. */
    art: { paper: string; frame?: string; mark: { src: string; width: number; height: number } }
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
      theme: "theme-light",
      colors: { "--muted-foreground": "#3a3226" },
      Mark: Postmark,
      markColor: "text-[#263e60]",
      room: "sm:pr-60",
      art: {
        paper: "/cards/postmarked-paper.webp",
        mark: { src: "/cards/postmarked-postmark.webp", width: 606, height: 279 },
      },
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
      art: {
        paper: "/cards/gilt-paper.webp",
        frame: "/cards/gilt-frame.webp",
        mark: { src: "/cards/gilt-seal.webp", width: 280, height: 280 },
      },
    },
  },
  embossed: {
    label: SPECIAL_CARDS.embossed,
    ink: "",
    tint: "bg-[#f3eee2]",
    special: {
      theme: "theme-light",
      Mark: PressedSeal,
      room: "sm:pr-36",
      art: {
        paper: "/cards/embossed-paper.webp",
        mark: { src: "/cards/embossed-seal.webp", width: 280, height: 280 },
      },
    },
  },
}
