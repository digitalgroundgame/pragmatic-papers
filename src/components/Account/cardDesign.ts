import type { CSSProperties } from "react"

import { type CardPieces, keyOfPicture, pieceFor, type PublishedPiece } from "./cardPieces"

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
  rounded?: string
  /** Ink soaks into paper and cloth, and they can be perforated. Plastic does neither. */
  porous: boolean
}

/** Rendered textures are twice their CSS size and repeat, since a card's height varies. */
const texture = (name: string, size: number): CSSProperties => ({
  backgroundImage: `url(/cards/${name}-paper.webp)`,
  backgroundSize: `${size}px`,
})

const brownInk = { "--card-foreground": "#231b13", "--muted-foreground": "#231b13" }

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
    colors: { "--card-foreground": "#f2ead6", "--muted-foreground": "#dfd8c0" },
    surface: texture("cloth", 380),
    porous: true,
  },
  blueprint: {
    label: "Blueprint",
    theme: "dark",
    colors: { "--card-foreground": "#f3f6f8", "--muted-foreground": "#f3f6f8" },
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
    colors: { "--card-foreground": "#fbf1df", "--muted-foreground": "#f8ecd8" },
    surface: texture("marbled", 560),
    porous: true,
  },
  tobacco: {
    label: "Tobacco leaf",
    theme: "dark",
    colors: { "--card-foreground": "#fbf0dc", "--muted-foreground": "#fbf0dc" },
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
    rounded: "rounded-2xl",
    porous: false,
  },
} satisfies Record<string, CardPaperLayer>

export type CardPaperName = keyof typeof CARD_PAPERS

export interface CardTrimLayer {
  label: string
  image: string
  /** Rubbed, for a card that's scuffed. */
  worn: string
  /** Foil catches less light on pale paper, so it's darker there: a CSS filter. */
  onLight?: string
  /** The totals' color on dark paper, to match the foil. */
  totals?: string
}

/**
 * What runs along a card's edge: a square picture cut as a border image, 80px (40 in CSS) from
 * each side, whose middle repeats.
 */
export const CARD_TRIMS = {
  gold: {
    label: "Gold foil",
    image: "/cards/gold-trim.webp",
    worn: "/cards/gold-trim-worn.webp",
    onLight: "brightness(0.68) saturate(1.7)",
    totals: "#e6c67c",
  },
  silver: {
    label: "Silver foil",
    image: "/cards/silver-trim.webp",
    worn: "/cards/silver-trim-worn.webp",
    onLight: "brightness(0.62)",
    totals: "#dfe5ea",
  },
  copper: {
    label: "Copper foil",
    image: "/cards/copper-trim.webp",
    worn: "/cards/copper-trim-worn.webp",
    onLight: "brightness(0.8)",
    totals: "#e9b795",
  },
} satisfies Record<string, CardTrimLayer>

export type CardTrimName = keyof typeof CARD_TRIMS

/**
 * What a card is held by, over any trim. The card lies on a wider piece, which shows for 8px all
 * around it and wraps over its corners: a border image too, cut 128px (64 in CSS) from each side.
 * `backing` is what's behind the card, which shows as it turns over.
 */
export const CARD_CORNERS = {
  leather: {
    label: "Leather",
    image: "/cards/leather-corners.webp",
    backing: "/cards/leather-backing.webp",
  },
} satisfies Record<string, { label: string; image: string; backing: string }>

export type CardCornersName = keyof typeof CARD_CORNERS

/**
 * How the line between the card's two parts is punched. Each is `perforation-<name>.webp`, which
 * repeats every 144px.
 */
export const CARD_PERFORATIONS = {
  pinholes: { label: "Pinholes" },
  fine: { label: "Fine holes" },
  wide: { label: "Wide holes, as on postage" },
  slits: { label: "Slits, as on a ticket" },
  zigzag: { label: "Zigzag cuts" },
} satisfies Record<string, { label: string }>

export type CardPerforationName = keyof typeof CARD_PERFORATIONS

interface CardWearLayer {
  label: string
  /** It splits, scuffs or dirties a perforated line, so it has a strip that follows the holes. */
  perforation?: boolean
  /** It dents or scratches the back's magnetic strip, as `strip-worn-<name>`. */
  strip?: boolean
  /** It soaks into paper, so it leaves anything plastic on the card dry. */
  soaks?: boolean
  /** A stain: how wide its picture is, and where its middle is before it slides, in percent. */
  spot?: { size: number; x: number; y: number }
  /** How far it can move across and down, in percent of the card. Without it, it stays put. */
  slides?: Record<"x" | "y", readonly [number, number]>
  /** How small and how large it gets, in percent of how it's drawn. */
  scales?: readonly [number, number]
  /**
   * For wear that comes in from an edge: how much its picture outgrows the card at its smallest,
   * which pushes the wear back out over the edge, and the point the picture grows from.
   */
  trim?: { x: number; y: number; from: string }
  /** It changes the card's outline, so it has a mask of what's left. */
  outline?: boolean
}

/**
 * What a card has been through, one thing each, so that any of them stack: the first here lies on
 * top. Each is `wear-<name>-wide.webp`, and `-tall` for a phone, stretched over any paper, and
 * one with an outline has the same two as `wear-<name>-edge`. A spot is one picture, and the tears
 * are two of each: those that slide across and those that slide down. A perforated line's place
 * depends on the card's height, so its strips are pictures of their own, `perforation-worn-<name>`.
 */
export const CARD_WEAR = {
  corner: {
    label: "Torn corner",
    outline: true,
    scales: [50, 100],
    trim: { x: 0.03, y: 0.03, from: "0% 0%" },
  },
  tears: {
    label: "Torn edges",
    outline: true,
    perforation: true,
    slides: { x: [-14, 14], y: [-25, 25] },
    scales: [50, 100],
    trim: { x: 0.045, y: 0.1, from: "50% 50%" },
  },
  scuffs: {
    label: "Scuffs",
    outline: true,
    perforation: true,
    strip: true,
    scales: [50, 100],
    trim: { x: 0.015, y: 0.015, from: "50% 50%" },
  },
  folds: { label: "Folds", perforation: true, strip: true, slides: { x: [-14, 14], y: [-25, 25] } },
  // Across only: the holes and the strip have pictures of where they're crossed.
  creases: { label: "Creases", perforation: true, strip: true, scales: [100, 130] },
  mail: {
    label: "Marks from the mail",
    slides: { x: [-50, 50], y: [-50, 50] },
    scales: [100, 140],
  },
  dirt: {
    label: "Dirt",
    soaks: true,
    perforation: true,
    scales: [50, 150],
    trim: { x: 0.3, y: 0.3, from: "50% 50%" },
  },
  coffee: {
    label: "Coffee ring",
    soaks: true,
    spot: { size: 360, x: 54, y: 86 },
    slides: { x: [-54, 46], y: [-86, 14] },
    // Any smaller and it isn't a cup's.
    scales: [85, 140],
  },
  water: {
    label: "Water stain",
    soaks: true,
    spot: { size: 450, x: 2, y: 97 },
    slides: { x: [-2, 98], y: [-97, 3] },
    scales: [60, 150],
  },
} as const satisfies Record<string, CardWearLayer>

export type CardWearName = keyof typeof CARD_WEAR

export interface CardWearPlace {
  /** How far it has moved from where it's drawn, in percent of the card. */
  x?: number
  y?: number
  /** Its size, in percent of how it's drawn. */
  scale?: number
}

interface CardFoldLayer {
  label: string
  /** The folds, and what they do to the holes and the strip they cross. */
  picture: string
  line: string
  /** Where the deepest fold down the card is drawn, in percent. A tear starts there. */
  x: number
  /** Whether a fold runs across the card too. */
  across: boolean
}

export const CARD_FOLDS = {
  half: { label: "in half", picture: "folds-half", line: "folds-half", x: 50, across: false },
  thirds: { label: "in thirds", picture: "folds-thirds", line: "folds", x: 33.4, across: false },
  quarters: {
    label: "in quarters",
    picture: "folds-quarters",
    line: "folds-half",
    x: 50,
    across: true,
  },
  sixths: { label: "in sixths", picture: "folds", line: "folds", x: 33.4, across: true },
  sixteenths: {
    label: "in sixteenths",
    picture: "folds-sixteenths",
    line: "folds-sixteenths",
    x: 50,
    across: true,
  },
} as const satisfies Record<string, CardFoldLayer>

export type CardFoldName = keyof typeof CARD_FOLDS

/**
 * Real stamp pads' colors, dark enough for any pale paper and quiet on a dark one. White is the loud
 * one there. No gold or silver: those are the foil seals'.
 */
export const CARD_INKS = {
  black: { label: "Black", color: "#19191a" },
  blue: { label: "Blue", color: "#1c2e47" },
  red: { label: "Red", color: "#5c1d12" },
  green: { label: "Green", color: "#1a412e" },
  purple: { label: "Purple", color: "#402957" },
  white: { label: "White", color: "#efe8d8" },
} satisfies Record<string, { label: string; color: string }>

export type CardInkName = keyof typeof CARD_INKS

/** How a sticker, postage stamp or label has held up since it was stuck on, whatever the card's wear. */
export const CARD_PIECE_AGES = {
  new: { label: "New" },
  used: { label: "Used" },
  old: { label: "Old" },
  ripped: { label: "Half ripped off" },
} satisfies Record<string, { label: string }>

export type CardPieceAge = keyof typeof CARD_PIECE_AGES

type PieceCorner = "topLeft" | "topRight" | "bottomLeft" | "bottomRight"

export interface CardMarkLayer {
  label: string
  /**
   * `ink` and `pressed` are part of the paper, `stuck` is a thin piece glued to it, and `wax` is
   * thick. A higher one lies over a flatter one.
   */
  kind: "ink" | "pressed" | "stuck" | "wax"
  /** An ink stamp's color unless a design picks another. Only the shape of its picture is used. */
  ink?: CardInkName
  /** The corner that bends as it's used. Clear of our name. */
  bend?: PieceCorner
  /** It has no corners, so the bend is drawn larger to reach it. */
  round?: boolean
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
  kind: "wax",
  image: { src: `/cards/${name}.webp`, width: 240, height: 240 },
  size: 112,
  tilt,
})

const postage = (label: string, name: string, tilt: number): CardMarkLayer => ({
  label: `Stamp: ${label}`,
  kind: "stuck",
  image: { src: `/cards/stamp-${name}.webp`, width: 232, height: 289 },
  bend: tilt > 0 ? "bottomRight" : "topRight",
  size: 132,
  tilt,
})

const sticker = (label: string, name: string, tilt: number): CardMarkLayer => ({
  label: `Sticker: ${label}`,
  kind: "stuck",
  image: { src: `/cards/sticker-${name}.webp`, width: 256, height: 256 },
  bend: tilt > 0 ? "topRight" : "topLeft",
  round: true,
  size: 120,
  tilt,
})

const ink = (
  label: string,
  name: string,
  [width, height]: [number, number],
  size: number,
  tilt: number,
  color: CardInkName,
): CardMarkLayer => ({
  label: `Ink: ${label}`,
  kind: "ink",
  ink: color,
  image: { src: `/cards/ink-${name}.webp`, width, height },
  size,
  tilt,
})

/**
 * What goes on a card's paper. To add one, put its picture in `public/cards` and a line here:
 * Storybook's controls and the tests read this list. The scripts that render the pictures are in
 * the private `card-art` repo.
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
  waxOrange: wax("Orange wax seal", "wax-seal-orange", 6),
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
  barcode: {
    label: "Label: Barcode",
    kind: "stuck",
    image: { src: "/cards/label-barcode.webp", width: 376, height: 156 },
    bend: "topLeft",
    size: 80,
    tilt: 1.5,
  },
  bookplate: {
    label: "Label: Bookplate",
    kind: "stuck",
    image: { src: "/cards/label-bookplate.webp", width: 232, height: 277 },
    bend: "topLeft",
    size: 132,
    tilt: -2,
  },
  postmark: {
    label: "Ink: Postmark",
    kind: "ink",
    ink: "blue",
    image: { src: "/cards/postmark.webp", width: 606, height: 279 },
    size: 112,
  },
  lateEdition: ink("Late edition", "late-edition", [280, 280], 128, -4, "black"),
  hotOffPress: ink("Hot off press", "hot-off-press", [400, 163], 76, -6, "purple"),
  coverToCover: ink("Cover to cover", "cover-to-cover", [280, 280], 124, -9, "blue"),
  wellRead: ink("Well read", "well-read", [380, 211], 96, 5, "green"),
  firstComment: ink("First comment", "first-comment", [320, 245], 108, -5, "red"),
  telegram: ink("Telegram", "telegram", [400, 242], 104, -3, "red"),
} satisfies Record<string, CardMarkLayer>

export type CardMarkName = keyof typeof CARD_MARKS

export interface CardDesign {
  paper: CardPaperName
  trim?: CardTrimName
  corners?: CardCornersName
  /** None unless it's set. Plastic can't be punched, so any of them presses a line into it. */
  perforation?: CardPerforationName
  /** Up to `MOST_MARKS`. A phone has room for the first only. */
  marks?: CardMarkName[]
  /** The ink a stamp is struck in, if it isn't its own. */
  inks?: Partial<Record<CardMarkName, CardInkName>>
  /** How each sticker, stamp and label has aged. Used unless it's set. */
  ages?: Partial<Record<CardMarkName, CardPieceAge>>
  /** Any of them, in any order. Only paper and cloth wear, so plastic ignores it. */
  wear?: CardWearName[]
  /** How it was folded, if it has folds. In sixths unless it's set. */
  fold?: CardFoldName
  /** Where each kind of wear is and how big. */
  placed?: Partial<Record<CardWearName, CardWearPlace>>
  /** Published pieces to draw it with, instead of the site's own copies. */
  pieces?: CardPieces
}

const paperKey = (paper: CardPaperName) =>
  `${paper.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}-paper`

const perforationPicture = (name: CardPerforationName) => `/cards/perforation-${name}.webp`

const paleFilter = ({ paleBrightness, paleSaturation }: PublishedPiece): string | undefined =>
  [
    paleBrightness && `brightness(${paleBrightness})`,
    typeof paleSaturation === "number" && `saturate(${paleSaturation})`,
  ]
    .filter(Boolean)
    .join(" ") || undefined

export function paperOf({ paper, pieces }: CardDesign): CardPaperLayer {
  const own: CardPaperLayer = CARD_PAPERS[paper]
  const piece = pieceFor(pieces, "paper", paperKey(paper))
  if (!piece) return own
  const { image, tone, tileSize, textColor, mutedColor, punched, porous } = piece
  return {
    ...own,
    theme: tone === "dark" ? "dark" : "theme-light",
    colors: {
      ...(textColor && { "--card-foreground": textColor }),
      ...(mutedColor && { "--muted-foreground": mutedColor }),
    },
    surface: {
      backgroundImage: `url(${image.src})`,
      ...(tileSize
        ? { backgroundSize: `${tileSize}px` }
        : { backgroundSize: "cover", backgroundPosition: "center" }),
    },
    punched: !!punched,
    porous: porous !== false,
  }
}

export function trimOf(design: CardDesign): CardTrimLayer | undefined {
  const { trim, pieces } = design
  if (!trim) return undefined
  const scuffed = paperOf(design).porous && design.wear?.includes("scuffs")
  const fresh: CardTrimLayer = CARD_TRIMS[trim]
  const own = scuffed ? { ...fresh, image: fresh.worn } : fresh
  const piece = pieceFor(pieces, "trim", keyOfPicture(fresh.image))
  if (!piece) return own
  return {
    ...own,
    image: scuffed ? fresh.worn : piece.image.src,
    onLight: paleFilter(piece),
    totals: piece.totalsColor ?? undefined,
  }
}

export function cornersPicture({ corners, pieces }: CardDesign): string | undefined {
  if (!corners) return undefined
  const { image } = CARD_CORNERS[corners]
  return pieceFor(pieces, "corners", keyOfPicture(image))?.image.src ?? image
}

export function perforationOf({ perforation, pieces }: CardDesign): string | undefined {
  if (!perforation) return undefined
  const own = perforationPicture(perforation)
  return pieceFor(pieces, "perforation", keyOfPicture(own))?.image.src ?? own
}

/** The keys in the Cards collection of all that a design is made of. */
export const pieceKeys = ({
  paper,
  trim,
  corners,
  perforation,
  marks = [],
}: CardDesign): string[] => [
  paperKey(paper),
  ...[
    trim && CARD_TRIMS[trim].image,
    corners && CARD_CORNERS[corners].image,
    perforation && perforationPicture(perforation),
    ...marks.map((mark) => CARD_MARKS[mark].image.src),
  ]
    .filter((src) => src !== undefined)
    .map(keyOfPicture),
]

/** A card's wear, topmost first. Corners hold the paper's edge, so nothing tears there. */
export function wearOf(design: CardDesign): { worn: CardWearName[]; outline: CardWearName[] } {
  const names = (Object.keys(CARD_WEAR) as CardWearName[]).filter(
    (name) => paperOf(design).porous && design.wear?.includes(name),
  )
  const cuts = (name: CardWearName) => "outline" in CARD_WEAR[name]
  return {
    worn: design.corners ? names.filter((name) => name === "scuffs" || !cuts(name)) : names,
    outline: design.corners ? [] : names.filter(cuts),
  }
}

/** The strip is tape, so stains don't soak into it and its folds don't fray. */
export const stripWear = (design: CardDesign): CardWearName[] =>
  wearOf(design).worn.filter((name) => "strip" in CARD_WEAR[name])

/** Which of a card's wear has reached the holes of its perforated line. */
export const perforationWear = (design: CardDesign): CardWearName[] =>
  wearOf(design).worn.filter((name) => "perforation" in CARD_WEAR[name])

export const foldOf = ({ fold = "sixths" }: CardDesign): CardFoldLayer => CARD_FOLDS[fold]

const FINISH_KINDS = {
  ink: "ink",
  foil: "pressed",
  embossed: "pressed",
  postage: "stuck",
  stuck: "stuck",
  wax: "wax",
} as const satisfies Record<NonNullable<PublishedPiece["finish"]>, CardMarkLayer["kind"]>

export function markOf(name: CardMarkName, pieces?: CardPieces): CardMarkLayer {
  const own: CardMarkLayer = CARD_MARKS[name]
  const piece = pieceFor(pieces, "mark", keyOfPicture(own.image.src))
  if (!piece?.finish || !piece.size) return own
  return {
    ...own,
    kind: FINISH_KINDS[piece.finish],
    ink: piece.finish === "ink" ? (piece.ink ?? own.ink) : undefined,
    image: piece.image,
    size: piece.size,
    tilt: piece.tilt ?? undefined,
    onLight: paleFilter(piece),
  }
}

export type MarkSpot = "top" | "beside" | "below" | "low"

export interface PlacedMark {
  name: CardMarkName
  spot: MarkSpot
  /** How far it is from the card's right edge, in pixels, where the card is wide enough. */
  right: number
  /** It stands too high off the card for a crease or stain to run over it. */
  raised: boolean
}

const EDGE = 32
const BELOW_ROOM = 140
/** How high each kind stands off the paper. */
const HEIGHTS = { ink: 0, pressed: 0, stuck: 1, wax: 2 }

export const markWidth = (name: CardMarkName, pieces?: CardPieces): number => {
  const { image, size } = markOf(name, pieces)
  return Math.round((size * image.width) / image.height)
}

/** A mark beside another laps over it a little, unless either is part of the paper. */
function besideRight(name: CardMarkName, top: CardMarkName, pieces?: CardPieces): number {
  const flat = [name, top].some((mark) => HEIGHTS[markOf(mark, pieces).kind] === 0)
  // The post office's mark runs well over the stamp it cancels.
  const lap = name === "postmark" ? 62 : flat ? -8 : 12
  return EDGE + markWidth(top, pieces) - lap
}

/** How many marks a card has room for. A phone shows the first only. */
export const MOST_MARKS = 4

/**
 * Where each mark goes, the flattest first, so that wax lies on a sticker and never under it. A
 * postmark is ink, but it's struck over the stamp beside it.
 */
export function placeMarks(marks: CardMarkName[] = [], pieces?: CardPieces): PlacedMark[] {
  const picked = [...new Set(marks)].slice(0, MOST_MARKS)
  const others: CardMarkName[] = picked.filter((name) => name !== "postmark")
  const stamped = picked.length > others.length && others.length > 0
  const [top = picked[0], below, ...rest] = others
  const [beside, low] = stamped ? (["postmark", ...rest] as const) : rest
  if (!top) return []
  const spots: Partial<Record<MarkSpot, CardMarkName>> = { top, below, beside, low }
  // The two lower spaces end at the totals, so a wide mark there would cover the last one.
  // With no narrow one to trade places with, it stays there.
  const narrow = (name?: CardMarkName) => !name || markWidth(name, pieces) <= BELOW_ROOM
  for (const spot of ["below", "low"] as const) {
    if (narrow(spots[spot])) continue
    const to = (["beside", "top"] as const).find((at) => narrow(spots[at]))
    if (to) [spots[spot], spots[to]] = [spots[to], spots[spot]]
  }
  const height = ({ name }: PlacedMark) =>
    name === "postmark" ? HEIGHTS.stuck + 0.5 : HEIGHTS[markOf(name, pieces).kind]
  return (Object.keys(spots) as MarkSpot[])
    .flatMap((spot): PlacedMark[] => {
      const name = spots[spot]
      if (!name) return []
      const next = spot === "beside" ? spots.top : spot === "low" ? spots.below : undefined
      // A postmark goes where the mark it's struck over goes.
      const lies = name === "postmark" ? spots.top! : name
      return [
        {
          name,
          spot,
          right: next ? besideRight(name, next, pieces) : EDGE,
          raised: markOf(lies, pieces).kind === "wax",
        },
      ]
    })
    .sort((a, b) => height(a) - height(b))
}
