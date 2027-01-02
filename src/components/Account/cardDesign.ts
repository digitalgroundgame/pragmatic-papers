import type { CSSProperties } from "react"

import { BASIC_PIECES } from "./basicPieces"
import { type CardPieces, pieceFor, type PublishedPiece } from "./cardPieces"
import type { CardStatName } from "./cardStats"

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

/** The one paper that's drawn in code. Readers can't pick it: the designer offers published papers. */
export const PLASTIC = "plastic"

const plastic: CardPaperLayer = {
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
}

/**
 * What runs along a card's edge: a square picture cut as a border image, 80px (40 in CSS) from
 * each side, whose middle repeats.
 */
export interface CardTrimLayer {
  label: string
  image: string
  /** Foil catches less light on pale paper, so it's darker there: a CSS filter. */
  onLight?: string
  /** The totals' color on dark paper, to match the foil. */
  totals?: string
}

/**
 * What's behind a card that corners hold, which shows as it turns over. Corners are a border image
 * too, cut 128px (64 in CSS) from each side.
 */
export const CORNERS_BACKING = "/cards/leather-backing.webp"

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

/** What a reader's initials can be printed on, in place of their picture. */
export const INITIALS_COLORS = {
  slate: { label: "Slate", color: "#3a4148" },
  black: CARD_INKS.black,
  blue: CARD_INKS.blue,
  red: CARD_INKS.red,
  green: CARD_INKS.green,
  purple: CARD_INKS.purple,
}

export type InitialsColorName = keyof typeof INITIALS_COLORS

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
  /** The paper itself raised, with no color of its own. */
  embossed?: boolean
  image: { src: string; width: number; height: number }
  /** Its height where it's largest; a phone shows it at half that. */
  size: number
  tilt?: number
  /** Foil's darker look on pale paper, as its trim's. */
  onLight?: string
}

/** How many marks a card holds. `placeMarks` has a spot for each. */
export const MOST_MARKS = 3

/** Each piece goes by its key in the Cards collection, or in `BASIC_PIECES`. */
export interface CardDesign {
  paper: string
  trim?: string
  corners?: string
  /** None unless it's set. Plastic can't be punched, so any of them presses a line into it. */
  perforation?: string
  /** Up to `MOST_MARKS`. */
  marks?: string[]
  /** The ink a stamp is struck in, if it isn't its own. */
  inks?: Partial<Record<string, CardInkName>>
  /** How each sticker, stamp and label has aged. Used unless it's set. */
  ages?: Partial<Record<string, CardPieceAge>>
  /** Any of them, in any order. Only paper and cloth wear, so plastic ignores it. */
  wear?: CardWearName[]
  /** How it was folded, if it has folds. In sixths unless it's set. */
  fold?: CardFoldName
  /** Where each kind of wear is and how big. */
  placed?: Partial<Record<CardWearName, CardWearPlace>>
  /** Their initials on this color instead of their picture. */
  photo?: InitialsColorName
  /** The totals on the front, in order. */
  stats?: CardStatName[]
  /** Achievements left off the front, by key, so that a new one shows. */
  hiddenPins?: string[]
  /** Published pieces to draw it with. Without one, only the site's basic pieces can be drawn. */
  pieces?: CardPieces
}

const findPiece = (
  kind: PublishedPiece["kind"],
  key: string | undefined,
  pieces: CardPieces | undefined,
): PublishedPiece | undefined =>
  key === undefined ? undefined : (pieceFor(pieces, kind, key) ?? pieceFor(BASIC_PIECES, kind, key))

const paleFilter = ({ paleBrightness, paleSaturation }: PublishedPiece): string | undefined =>
  [
    paleBrightness && `brightness(${paleBrightness})`,
    typeof paleSaturation === "number" && `saturate(${paleSaturation})`,
  ]
    .filter(Boolean)
    .join(" ") || undefined

const CREAM: PublishedPiece = BASIC_PIECES["cream-paper"]

export function paperOf({ paper, pieces }: CardDesign): CardPaperLayer {
  if (paper === PLASTIC) return plastic
  const { name, image, tone, tileSize, textColor, mutedColor, punched, porous } =
    findPiece("paper", paper, pieces) ?? CREAM
  return {
    label: name,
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

export function trimOf({ trim, pieces }: CardDesign): CardTrimLayer | undefined {
  const piece = findPiece("trim", trim, pieces)
  return (
    piece && {
      label: piece.name,
      image: piece.image.src,
      onLight: paleFilter(piece),
      totals: piece.totalsColor ?? undefined,
    }
  )
}

export const cornersPicture = ({ corners, pieces }: CardDesign): string | undefined =>
  findPiece("corners", corners, pieces)?.image.src

export const perforationOf = ({ perforation, pieces }: CardDesign): string | undefined =>
  findPiece("perforation", perforation, pieces)?.image.src

/**
 * The design with only what there's a picture of, since a piece can be taken down after it's put
 * on a card.
 */
export function drawable(design: CardDesign): CardDesign {
  const { paper, trim, corners, perforation, marks = [], pieces } = design
  const found = (kind: PublishedPiece["kind"], key: string | undefined) =>
    findPiece(kind, key, pieces) && key
  return {
    ...design,
    paper: paper === PLASTIC ? paper : (found("paper", paper) ?? "cream-paper"),
    trim: found("trim", trim),
    corners: found("corners", corners),
    perforation: found("perforation", perforation),
    marks: marks.filter((key) => {
      const mark = findPiece("mark", key, pieces)
      return mark?.finish && mark.size
    }),
  }
}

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

/** The corner that bends, clear of our name: the top left of a label, and by its tilt on the rest. */
function bendOf({ finish, tilt, image }: PublishedPiece): Pick<CardMarkLayer, "bend" | "round"> {
  const leansRight = (tilt ?? 0) > 0
  if (finish === "postage") return { bend: leansRight ? "bottomRight" : "topRight" }
  if (finish !== "stuck") return {}
  // A sticker is round, and a label isn't.
  const round = image.width === image.height
  return { round, bend: round && leansRight ? "topRight" : "topLeft" }
}

export function markOf(name: string, pieces?: CardPieces): CardMarkLayer {
  const piece = findPiece("mark", name, pieces)
  if (!piece?.finish || !piece.size)
    throw new Error(`No mark is called ${name}: use drawable() first`)
  return {
    label: piece.name,
    embossed: piece.finish === "embossed",
    kind: FINISH_KINDS[piece.finish],
    ink: piece.finish === "ink" ? (piece.ink ?? "black") : undefined,
    image: piece.image,
    size: piece.size,
    tilt: piece.tilt ?? undefined,
    onLight: paleFilter(piece),
    ...bendOf(piece),
  }
}

export type MarkSpot = "top" | "beside" | "below"

export interface PlacedMark {
  name: string
  spot: MarkSpot
  /** How far it is from the card's right edge, in pixels, where the card is wide enough. */
  right: number
  /** Its place in a phone's row, from 0: a postmark's is right after the stamp it cancels. */
  column: number
  /** It stands too high off the card for a crease or stain to run over it. */
  raised: boolean
}

const EDGE = 32
const BELOW_ROOM = 140
/** How high each kind stands off the paper. */
const HEIGHTS = { ink: 0, pressed: 0, stuck: 1, wax: 2 }

export const markWidth = (name: string, pieces?: CardPieces): number => {
  const { image, size } = markOf(name, pieces)
  return Math.round((size * image.width) / image.height)
}

/** A mark beside another laps over it a little, unless either is part of the paper. */
function besideRight(name: string, top: string, pieces?: CardPieces): number {
  const flat = [name, top].some((mark) => HEIGHTS[markOf(mark, pieces).kind] === 0)
  // The post office's mark runs well over the stamp it cancels.
  const lap = name === "postmark" ? 62 : flat ? -8 : 12
  return EDGE + markWidth(top, pieces) - lap
}

/**
 * Where each mark goes, the flattest first, so that wax lies on a sticker and never under it. A
 * postmark is ink, but it's struck over the stamp beside it.
 */
export function placeMarks(marks: string[] = [], pieces?: CardPieces): PlacedMark[] {
  const picked = [...new Set(marks)].slice(0, MOST_MARKS)
  const others: string[] = picked.filter((name) => name !== "postmark")
  let [top = picked[0], below, beside] = others
  if (!top) return []
  const stamped = picked.length > others.length && others.length > 0
  // The space below ends at the totals, so a wide mark there would cover the last one.
  // With no narrow one to trade places with, it stays there.
  const narrow = (name?: string) => !name || markWidth(name, pieces) <= BELOW_ROOM
  if (!narrow(below)) {
    if (!stamped && narrow(beside)) [below, beside] = [beside, below]
    else if (narrow(top)) [top, below] = [below!, top]
  }
  if (stamped) beside = "postmark"
  const height = ({ name }: PlacedMark) =>
    name === "postmark" ? HEIGHTS.stuck + 0.5 : HEIGHTS[markOf(name, pieces).kind]
  // A postmark goes where the mark it's struck over goes.
  const raised = (name: string) => markOf(name === "postmark" ? top : name, pieces).kind === "wax"
  const place = (name: string, spot: MarkSpot, column: number, right = EDGE): PlacedMark => ({
    name,
    spot,
    column,
    right,
    raised: raised(name),
  })
  const placed = [place(top, "top", 0)]
  if (below) placed.push(place(below, "below", stamped ? 2 : 1))
  if (beside)
    placed.push(place(beside, "beside", stamped ? 1 : 2, besideRight(beside, top, pieces)))
  return placed.sort((a, b) => height(a) - height(b))
}
