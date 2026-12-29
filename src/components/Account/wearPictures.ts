import type React from "react"

import {
  CARD_WEAR,
  type CardDesign,
  type CardWearName,
  type CardWearPlace,
  foldOf,
} from "./cardDesign"

interface WearPicture {
  wide: string
  tall: string
  size: string
  at: string
  repeat: "repeat" | "no-repeat"
}

const within = ([least, most]: readonly [number, number], value: number) =>
  Math.min(most, Math.max(least, value))

/** Where a design has put one kind of wear and how big, within its range. */
export function placeOf(design: CardDesign, name: CardWearName): Required<CardWearPlace> {
  const along = (axis: "x" | "y") => {
    // A tear starts at a fold, so it goes where the fold goes.
    const folded = design.wear?.includes("folds") && (axis === "x" || foldOf(design).across)
    const moved = name === "tears" && folded ? "folds" : name
    const { slides } = CARD_WEAR[moved] as (typeof CARD_WEAR)["folds" | "corner"] & {
      slides?: Record<"x" | "y", readonly [number, number]>
    }
    if (!slides || (moved === "folds" && !folded)) return 0
    return within(slides[axis], design.placed?.[moved]?.[axis] ?? 0)
  }
  const layer = CARD_WEAR[name]
  const scale = "scales" in layer ? within(layer.scales, design.placed?.[name]?.scale ?? 100) : 100
  return { x: along("x"), y: along("y"), scale }
}

const file = (name: string) => `url(/cards/${name}.webp)`

/** A picture as big as the card. */
const still = (name: string): WearPicture => ({
  wide: file(`${name}-wide`),
  tall: file(`${name}-tall`),
  size: "100% 100%",
  at: "50% 50%",
  repeat: "repeat",
})

const percent = (share: number) => `${+(share * 100).toFixed(1)}%`

/** How much larger than the card to show the picture of wear that comes in from an edge. */
function outgrown(design: CardDesign, name: CardWearName) {
  const layer = CARD_WEAR[name]
  if (!("trim" in layer)) return undefined
  const [least, most] = layer.scales
  const pushed = (most - placeOf(design, name).scale) / (most - least)
  return { x: 1 + layer.trim.x * pushed, y: 1 + layer.trim.y * pushed, from: layer.trim.from }
}

/** Wear that stays where it's drawn, and grows in from the edge or out across the card. */
function rooted(design: CardDesign, name: CardWearName, picture: string): WearPicture {
  const { x, y, from } = outgrown(design, name) ?? {
    x: placeOf(design, name).scale / 100,
    y: 1,
    from: "50% 50%",
  }
  return { ...still(picture), size: `${percent(x)} ${percent(y)}`, at: from }
}

/** Where the tears are drawn, in percent: one down from the top, one in from the right. */
const TEAR = { x: 33.4, y: 51.2 }

/** The mail's spatter, in percent, which stays put as the marks get bigger. */
const SPATTER = { x: 40, y: 9 }

/**
 * The folds and the mail's marks repeat without a seam. A picture as big as the card can't be moved
 * by a percentage, which counts from the room that's left over, so none is within 1% of that. The
 * resizing would pull a fold off the tear that starts there, so one point is fixed.
 */
const seamless = (
  name: string,
  { x, y }: { x: number; y?: number },
  fixed: { x: number; y: number },
  scale = 100,
): WearPicture => {
  const size = (scale + (scale > 100 ? 1 : -1)) / 100
  const at = (moved: number, from: number) => `${(moved / (1 - size) + from).toFixed(1)}%`
  return {
    ...still(name),
    size: `${percent(size)} ${y === undefined ? "100%" : percent(size)}`,
    at: `${at(x, fixed.x)} ${y === undefined ? "0" : at(y, fixed.y)}`,
  }
}

/** A picture that's drawn twice over, side by side, so half of it always covers the card. */
const twice = (name: string, axis: "x" | "y", shift: number, deep = 1): WearPicture => {
  const at = `${+((100 - shift) % 100).toFixed(1)}%`
  return {
    ...still(name),
    size: axis === "x" ? `200% ${percent(deep)}` : `${percent(deep)} 200%`,
    at: axis === "x" ? `${at} 50%` : `50% ${at}`,
  }
}

/** One stain, at its own size, by where its middle is. */
function spot(name: string, size: number, x: number, y: number): WearPicture {
  const middle = (at: number) =>
    `calc(${at}% + ${((at / 100 - 0.5) * size).toFixed(1)}px * var(--spot))`
  return {
    wide: file(name),
    tall: file(name),
    size: `calc(${size}px * var(--spot))`,
    at: `${middle(x)} ${middle(y)}`,
    repeat: "no-repeat",
  }
}

const tears = (suffix: string, design: CardDesign) => {
  const { x, y } = placeOf(design, "tears")
  const deep = outgrown(design, "tears")
  const toFold = design.wear?.includes("folds") ? foldOf(design).x - TEAR.x : 0
  return [
    twice(`wear-tears-across${suffix}`, "x", x + toFold, deep?.y),
    twice(`wear-tears-down${suffix}`, "y", y, deep?.x),
  ]
}

/** The wear all over a card. */
export const wearPictures = (design: CardDesign, names: CardWearName[]): WearPicture[] =>
  names.flatMap((name) => {
    const place = placeOf(design, name)
    const layer = CARD_WEAR[name]
    if (name === "tears") return tears("", design)
    if (name === "folds")
      return [seamless(`wear-${foldOf(design).picture}`, place, { ...TEAR, x: foldOf(design).x })]
    if ("spot" in layer) {
      const { size, x, y } = layer.spot
      return [spot(`wear-${name}`, (size * place.scale) / 100, x + place.x, y + place.y)]
    }
    return [
      "slides" in layer
        ? seamless(`wear-${name}`, place, SPATTER, place.scale)
        : rooted(design, name, `wear-${name}`),
    ]
  })

/** What's left of the card, for each kind of wear that changes its outline. */
export const outlinePictures = (design: CardDesign, names: CardWearName[]): WearPicture[] =>
  names.flatMap((name) =>
    name === "tears" ? tears("-edge", design) : [rooted(design, name, `wear-${name}-edge`)],
  )

/** The wear along a perforated line or the magnetic strip, which moves with the folds above it. */
export const linePictures = (
  design: CardDesign,
  names: CardWearName[],
  line: "perforation" | "strip",
): WearPicture[] =>
  names.map((name) => {
    const folds = name === "folds" ? foldOf(design) : undefined
    const drawn = `${line}-worn-${folds?.line ?? name}`
    const picture = folds
      ? seamless(drawn, { x: placeOf(design, name).x }, { ...TEAR, x: folds.x })
      : name === "creases"
        ? rooted(design, name, drawn)
        : still(drawn)
    return line === "strip" ? { ...picture, wide: file(drawn), tall: file(drawn) } : picture
  })

/** For `WORN` or `CUT`. */
export const wearStyle = (pictures: WearPicture[]): React.CSSProperties => {
  const list = (part: keyof WearPicture) => pictures.map((picture) => picture[part]).join(", ")
  return {
    "--wear-wide": list("wide"),
    "--wear-tall": list("tall"),
    "--wear-size": list("size"),
    "--wear-at": list("at"),
    "--wear-repeat": list("repeat"),
  } as React.CSSProperties
}

/** Draws all of a box's wear, in the shape that fits the screen. */
export const WORN =
  "[--spot:0.72] bg-(image:--wear-tall) bg-(position:--wear-at) bg-(length:--wear-size) [background-repeat:var(--wear-repeat)] sm:[--spot:1] sm:bg-(image:--wear-wide)"

/** Cuts a box to what every outline leaves. */
export const CUT =
  "[mask-image:var(--wear-tall)] mask-intersect [mask-position:var(--wear-at)] [mask-size:var(--wear-size)] sm:[mask-image:var(--wear-wide)]"
