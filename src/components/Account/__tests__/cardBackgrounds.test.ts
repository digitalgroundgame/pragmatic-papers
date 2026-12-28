import { describe, expect, it } from "vitest"

import { SPECIAL_CARDS, type SpecialCard } from "@/collections/Users/cardBackground"

import { CARD_BACKGROUND_LOOKS } from "../cardBackgrounds"

type Rgb = [number, number, number]

const rgb = (hex: string): Rgb =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb

/** The hex color and opacity in a `bg-…` class. */
function background(className: string): { color: Rgb; alpha: number } {
  const [, hex, percent] = /^bg-(?:\[(#[0-9a-f]{6})\]|white)(?:\/(\d+))?$/.exec(className) ?? []
  return { color: rgb(hex ?? "#ffffff"), alpha: percent ? Number(percent) / 100 : 1 }
}

const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

// axe can't measure text over a masked pattern, so the stories don't catch a pattern that's too strong.
describe("a special card's text", () => {
  const cards = (Object.keys(SPECIAL_CARDS) as SpecialCard[]).flatMap((card) => {
    const { ink, tint, special } = CARD_BACKGROUND_LOOKS[card]
    return Object.entries(special?.colors ?? {}).map(([name, color]) => ({
      card,
      name,
      color,
      ink,
      tint,
    }))
  })

  it.each(cards)("$name reads on $card, over its pattern too", ({ color, ink, tint }) => {
    const paper = background(tint).color
    expect(contrast(rgb(color), paper)).toBeGreaterThanOrEqual(4.5)
    if (!ink) return
    const over = background(ink)
    const inked = paper.map(
      (value, i) => value * (1 - over.alpha) + over.color[i]! * over.alpha,
    ) as Rgb
    expect(contrast(rgb(color), inked)).toBeGreaterThanOrEqual(4.5)
  })
})
