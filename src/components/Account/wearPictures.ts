import type React from "react"

import { CARD_WEAR, type CardDesign, type CardWearName, foldOf } from "./cardLayers"

interface WearPicture {
  wide: string
  tall: string
  size: string
  at: string
  repeat: "repeat" | "no-repeat"
}

/** How far a design has slid one kind of wear, in percent of the card and within its range. */
export function slideOf(design: CardDesign, name: CardWearName): { x: number; y: number } {
  const along = (axis: "x" | "y") => {
    // A tear starts at a fold, so it goes where the fold goes.
    const folded = design.wear?.includes("folds") && (axis === "x" || foldOf(design).across)
    const moved = name === "tears" && folded ? "folds" : name
    const { slides } = CARD_WEAR[moved] as (typeof CARD_WEAR)["folds" | "corner"] & {
      slides?: Record<"x" | "y", readonly [number, number]>
    }
    if (!slides || (moved === "folds" && !folded)) return 0
    const [least, most] = slides[axis]
    return Math.min(most, Math.max(least, design.slide?.[moved]?.[axis] ?? 0))
  }
  return { x: along("x"), y: along("y") }
}

const file = (name: string) => `url(/cards/${name}.webp)`

/** A picture as big as the card, which stays where it's drawn. */
const still = (name: string): WearPicture => ({
  wide: file(`${name}-wide`),
  tall: file(`${name}-tall`),
  size: "100% 100%",
  at: "0 0",
  repeat: "repeat",
})

/** Where the tears are drawn, in percent: one down from the top, one in from the right. */
const TEAR = { x: 33.4, y: 51.2 }

/**
 * The folds and the mail's marks repeat without a seam. A picture as big as the card can't be moved by a percentage,
 * which counts from the room that's left over, so each is 99%: 100% of what's left moves it 1% of
 * the card. The shrinking would pull a fold off the tear that starts there, so that's put back.
 */
const seamless = (
  name: string,
  { x, y }: { x: number; y?: number },
  foldX: number,
): WearPicture => ({
  ...still(name),
  size: `99% ${y === undefined ? "100%" : "99%"}`,
  at: `${((x + foldX / 100) * 100).toFixed(1)}% ${y === undefined ? "0" : `${((y + TEAR.y / 100) * 100).toFixed(1)}%`}`,
})

/** A picture that's drawn twice over, side by side, so half of it always covers the card. */
const twice = (name: string, axis: "x" | "y", shift: number): WearPicture => {
  const at = `${+((100 - shift) % 100).toFixed(1)}%`
  return {
    ...still(name),
    size: axis === "x" ? "200% 100%" : "100% 200%",
    at: axis === "x" ? `${at} 0` : `0 ${at}`,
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
  const { x, y } = slideOf(design, "tears")
  const toFold = design.wear?.includes("folds") ? foldOf(design).x - TEAR.x : 0
  return [
    twice(`wear-tears-across${suffix}`, "x", x + toFold),
    twice(`wear-tears-down${suffix}`, "y", y),
  ]
}

/** The wear all over a card. */
export const wearPictures = (design: CardDesign, names: CardWearName[]): WearPicture[] =>
  names.flatMap((name) => {
    const slide = slideOf(design, name)
    const layer = CARD_WEAR[name]
    if (name === "tears") return tears("", design)
    if (name === "folds")
      return [seamless(`wear-${foldOf(design).picture}`, slide, foldOf(design).x)]
    if ("spot" in layer) {
      const { size, x, y } = layer.spot
      return [spot(`wear-${name}`, size, x + slide.x, y + slide.y)]
    }
    return ["slides" in layer ? seamless(`wear-${name}`, slide, TEAR.x) : still(`wear-${name}`)]
  })

/** What's left of the card, for each kind of wear that changes its outline. */
export const outlinePictures = (design: CardDesign, names: CardWearName[]): WearPicture[] =>
  names.flatMap((name) =>
    name === "tears" ? tears("-edge", design) : [still(`wear-${name}-edge`)],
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
    const picture = folds ? seamless(drawn, { x: slideOf(design, name).x }, folds.x) : still(drawn)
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
