import type { CSSProperties } from "react"

export interface CardPaperLayer {
  label: string
  /** A design looks the same in both of the site's themes, so its paper brings its own. */
  theme: "theme-light" | "dark"
  /** The card's text colors on this paper, inline to win over the theme's own. */
  colors?: Record<`--${string}`, string>
  surface: CSSProperties
  /** Holes down the edge the sheet was filed by, and a line that the front's print keeps right of. */
  punched?: boolean
  /** Only plastic is cut with rounded corners. */
  corners?: string
  /** Ink soaks into paper and cloth, and they can be perforated. Plastic does neither. */
  porous: boolean
}

/** Rendered textures are twice their CSS size and repeat, since a card's height varies. */
const texture = (name: string, size: number): CSSProperties => ({
  backgroundImage: `url(/cards/${name}-paper.webp)`,
  backgroundSize: `${size}px`,
})

const brownInk = { "--card-foreground": "#231b13", "--muted-foreground": "#332b20" }

/** What a card is made of. A design has one. */
export const CARD_PAPERS = {
  cream: {
    label: "Cream paper",
    theme: "theme-light",
    colors: { "--card-foreground": "#1f1c18", "--muted-foreground": "#57524a" },
    surface: texture("cream", 560),
    porous: true,
  },
  kraft: {
    label: "Kraft paper",
    theme: "theme-light",
    colors: brownInk,
    surface: texture("kraft", 560),
    porous: true,
  },
  library: {
    label: "Library card",
    theme: "theme-light",
    colors: brownInk,
    surface: texture("library", 560),
    porous: true,
  },
  cloth: {
    label: "Green cloth",
    theme: "dark",
    colors: { "--card-foreground": "#f2ead6", "--muted-foreground": "#cfc7ae" },
    surface: texture("cloth", 380),
    porous: true,
  },
  blueprint: {
    label: "Blueprint",
    theme: "dark",
    colors: { "--card-foreground": "#f3f6f8", "--muted-foreground": "#dbe6ed" },
    surface: texture("blueprint", 400),
    porous: true,
  },
  telegram: {
    label: "Telegram",
    theme: "theme-light",
    colors: brownInk,
    surface: texture("telegram", 560),
    porous: true,
  },
  looseLeaf: {
    label: "Loose leaf",
    theme: "theme-light",
    colors: { "--card-foreground": "#1c1f26", "--muted-foreground": "#4b505a" },
    surface: texture("loose-leaf", 560),
    punched: true,
    porous: true,
  },
  marbled: {
    label: "Marbled paper",
    theme: "dark",
    colors: { "--card-foreground": "#fbf1df", "--muted-foreground": "#efe0c8" },
    surface: texture("marbled", 560),
    porous: true,
  },
  tobacco: {
    label: "Tobacco leaf",
    theme: "dark",
    colors: { "--card-foreground": "#fbf0dc", "--muted-foreground": "#eedfc4" },
    // One leaf, so it covers the card rather than repeating.
    surface: { ...texture("tobacco", 0), backgroundSize: "cover", backgroundPosition: "center" },
    porous: true,
  },
  plastic: {
    label: "Plastic library card",
    theme: "dark",
    colors: { "--card-foreground": "#f6faf9", "--muted-foreground": "#d6e8e6" },
    surface: {
      backgroundImage: [
        "linear-gradient(115deg, #fff0 32%, #ffffff24 41%, #ffffff0a 49%, #fff0 49.5%)",
        "radial-gradient(130% 120% at 100% 118%, #0a3f47 42%, #0a3f4700 42.3%)",
        "radial-gradient(130% 120% at 100% 118%, #0c4c54 56%, #0c4c5400 56.3%)",
        "linear-gradient(#0f5c65, #0d545c)",
      ].join(", "),
      boxShadow: "inset 0 0 0 1px #ffffff2e, inset 0 -2px 3px #00000059",
    },
    corners: "rounded-2xl",
    porous: false,
  },
} satisfies Record<string, CardPaperLayer>

export type CardPaperName = keyof typeof CARD_PAPERS

export interface CardTrimLayer {
  label: string
  image: string
  /** Foil catches less light on pale paper, so it's darker there. */
  onLight?: string
  /** The totals' color on dark paper, to match the foil. */
  totals?: string
  /** The card lies on a wider piece, which shows for 8px all around it. */
  backing?: boolean
}

/**
 * What runs along a card's edge: a square picture cut as a border image, 80px (40 in CSS) from
 * each side, or 128px (64 in CSS) with a backing, whose middle repeats.
 */
export const CARD_TRIMS = {
  gold: {
    label: "Gold foil",
    image: "/cards/gold-trim.webp",
    onLight: "brightness-[.68] saturate-[1.7]",
    totals: "text-[#e6c67c]",
  },
  silver: {
    label: "Silver foil",
    image: "/cards/silver-trim.webp",
    onLight: "brightness-[.62]",
    totals: "text-[#dfe5ea]",
  },
  copper: {
    label: "Copper foil",
    image: "/cards/copper-trim.webp",
    onLight: "brightness-[.8]",
    totals: "text-[#e9b795]",
  },
  stitched: {
    label: "Stitching",
    image: "/cards/stitched-trim.webp",
    onLight: "brightness-[.6] saturate-[1.4]",
  },
  corners: { label: "Leather corners", image: "/cards/leather-trim.webp", backing: true },
} satisfies Record<string, CardTrimLayer>

export type CardTrimName = keyof typeof CARD_TRIMS

/**
 * What a card has been through. Each look is `wear-<name>-wide.webp`, and `-tall` for a phone,
 * stretched over any paper, with an `-edge` mask that cuts the card to what's left of it.
 */
export const CARD_WEAR = {
  handled: { label: "Handled" },
  folded: { label: "Folded" },
  posted: { label: "Been through the post" },
  coffee: { label: "Coffee ring" },
  damp: { label: "Water stain" },
} satisfies Record<string, { label: string }>

export type CardWearName = keyof typeof CARD_WEAR

export interface CardMarkLayer {
  label: string
  /**
   * `ink` soaks into light paper and turns white on dark, `pressed` is part of the paper, and
   * `stuck` sits on it with a shadow.
   */
  kind: "ink" | "pressed" | "stuck"
  image: { src: string; width: number; height: number }
  /** Its height where it's largest; a phone shows it at half that. */
  size: number
  tilt?: number
  /** Foil's darker look on pale paper, as its trim's. */
  onLight?: string
}

const foilSeal = (label: string, foil: "gold" | "silver" | "copper"): CardMarkLayer => ({
  label,
  kind: "pressed",
  image: { src: `/cards/${foil}-seal.webp`, width: 280, height: 280 },
  size: 124,
  onLight: CARD_TRIMS[foil].onLight,
})

const wax = (label: string, name: string, tilt: number): CardMarkLayer => ({
  label,
  kind: "stuck",
  image: { src: `/cards/${name}.webp`, width: 240, height: 240 },
  size: 112,
  tilt,
})

const postage = (label: string, name: string, tilt: number): CardMarkLayer => ({
  label: `Stamp: ${label}`,
  kind: "stuck",
  image: { src: `/cards/stamp-${name}.webp`, width: 232, height: 280 },
  size: 132,
  tilt,
})

const sticker = (label: string, name: string, tilt: number): CardMarkLayer => ({
  label: `Sticker: ${label}`,
  kind: "stuck",
  image: { src: `/cards/sticker-${name}.webp`, width: 256, height: 256 },
  size: 120,
  tilt,
})

const ink = (
  label: string,
  name: string,
  [width, height]: [number, number],
  size: number,
  tilt: number,
): CardMarkLayer => ({
  label: `Ink: ${label}`,
  kind: "ink",
  image: { src: `/cards/ink-${name}.webp`, width, height },
  size,
  tilt,
})

/**
 * What goes on a card's paper. To add one, put its picture in `public/cards` and a line here:
 * Storybook's controls and the tests read this list.
 */
export const CARD_MARKS = {
  goldSeal: foilSeal("Gold seal", "gold"),
  silverSeal: foilSeal("Silver seal", "silver"),
  copperSeal: foilSeal("Copper seal", "copper"),
  embossedSeal: {
    label: "Embossed seal",
    kind: "pressed",
    image: { src: "/cards/embossed-seal.webp", width: 280, height: 280 },
    size: 124,
  },
  waxSeal: wax("Green wax seal", "wax-seal", 8),
  waxNavy: wax("Navy wax seal", "wax-seal-navy", -10),
  waxPlum: wax("Plum wax seal", "wax-seal-plum", 4),
  waxHoney: wax("Honey wax seal", "wax-seal-honey", -5),
  elections: postage("Elections", "elections", 4),
  courts: postage("The courts", "courts", -3),
  floorTime: postage("Floor time", "floor-time", 3),
  economy: postage("Economy", "economy", -4),
  world: postage("World", "world", 3),
  science: postage("Science", "science", -2),
  firstEdition: postage("First edition", "first-edition", -4),
  newsletter: postage("Newsletter", "newsletter", 4),
  sundayReader: postage("Sunday reader", "sunday-reader", -3),
  nightOwl: postage("Night owl", "night-owl", 5),
  wholeThing: sticker("Read the whole thing", "whole-thing", -7),
  coffee: sticker("Powered by coffee", "coffee", 6),
  bookplate: {
    label: "Bookplate",
    kind: "stuck",
    image: { src: "/cards/sticker-bookplate.webp", width: 232, height: 277 },
    size: 132,
    tilt: -2,
  },
  postmark: {
    label: "Ink: Postmark",
    kind: "ink",
    image: { src: "/cards/postmark.webp", width: 606, height: 279 },
    size: 112,
  },
  lateEdition: ink("Late edition", "late-edition", [280, 280], 128, -4),
  hotOffPress: ink("Hot off press", "hot-off-press", [400, 163], 76, -6),
  coverToCover: ink("Cover to cover", "cover-to-cover", [280, 280], 124, -9),
  wellRead: ink("Well read", "well-read", [380, 211], 96, 5),
  firstComment: ink("First comment", "first-comment", [320, 245], 108, -5),
  telegram: ink("Telegram", "telegram", [400, 242], 104, -3),
  barcode: {
    label: "Barcode",
    kind: "stuck",
    image: { src: "/cards/barcode.svg", width: 240, height: 92 },
    size: 72,
  },
} satisfies Record<string, CardMarkLayer>

export type CardMarkName = keyof typeof CARD_MARKS

export interface CardDesign {
  paper: CardPaperName
  trim?: CardTrimName
  /** Up to three. A phone has room for the first only. */
  marks?: CardMarkName[]
  /** Only paper and cloth wear, so plastic ignores it. */
  wear?: CardWearName
}

export const paperOf = ({ paper }: CardDesign): CardPaperLayer => CARD_PAPERS[paper]
export const trimOf = ({ trim }: CardDesign): CardTrimLayer | undefined => trim && CARD_TRIMS[trim]
export const wearOf = (design: CardDesign): CardWearName | undefined =>
  paperOf(design).porous ? design.wear : undefined
export const markOf = (name: CardMarkName): CardMarkLayer => CARD_MARKS[name]

export type MarkSpot = "top" | "beside" | "below"

/** Where each mark goes. A postmark beside a stamp runs over its edge, as the post office's does. */
export function placeMarks(marks: CardMarkName[] = []): { name: CardMarkName; spot: MarkSpot }[] {
  const picked = [...new Set(marks)].slice(0, 3)
  const others = picked.filter((name) => name !== "postmark")
  if (!others.length) return picked.map((name) => ({ name, spot: "top" }))
  const spots: MarkSpot[] =
    picked.length > others.length ? ["top", "below"] : ["top", "below", "beside"]
  const placed = others.map((name, i) => ({ name, spot: spots[i]! }))
  return picked.length > others.length ? [...placed, { name: "postmark", spot: "beside" }] : placed
}
