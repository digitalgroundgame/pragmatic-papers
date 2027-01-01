import { describe, expect, it } from "vitest"

import { STAND_INS } from "@/stories/fixtures/cardPieces"

import { BASIC_PIECES } from "../basicPieces"
import { type CardDesign, markOf, MOST_MARKS, paperOf } from "../cardDesign"
import { describeCard, keysOfKind, randomCard } from "../randomCard"

const pieces = { ...BASIC_PIECES, ...STAND_INS }

/** The same numbers every run, spread evenly. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

const cards = () => {
  const random = seeded(7)
  return Array.from({ length: 600 }, () => randomCard(pieces, random))
}

describe("randomCard", () => {
  it("deals every paper and mark, with and without each other layer", () => {
    const dealt = cards()
    const all = (of: (card: CardDesign) => unknown) => new Set(dealt.flatMap(of))
    expect(all(({ paper }) => paper).size).toBe(keysOfKind(pieces, "paper").length + 1)
    expect(all(({ marks }) => marks).size).toBe(keysOfKind(pieces, "mark").length)
    for (const layer of ["trim", "corners", "perforation"] as const) {
      expect(all((card) => card[layer]).size).toBeGreaterThan(1)
      expect(all((card) => card[layer])).toContain(undefined)
    }
  })

  it("slides only wear that's on the card, and inks only its stamps", () => {
    const dealt = cards()
    expect(dealt.some(({ placed }) => placed!.coffee?.x)).toBe(true)
    for (const { marks, inks, ages, wear, placed, fold } of dealt) {
      for (const name of Object.keys(placed!)) expect(wear).toContain(name)
      expect(!!fold).toBe(wear!.includes("folds"))
      expect(Object.keys(inks!)).toEqual(marks!.filter((mark) => markOf(mark, pieces).ink))
      expect(Object.keys(ages!)).toEqual(
        marks!.filter((mark) => markOf(mark, pieces).kind === "stuck"),
      )
    }
  })

  it("deals white ink on dark paper only", () => {
    const white = cards().filter(({ inks }) => Object.values(inks!).includes("white"))
    expect(white.length).toBeGreaterThan(0)
    for (const card of white) expect(paperOf(card).theme).toBe("dark")
  })

  it("never repeats a mark or wears plastic", () => {
    for (const { paper, marks, wear } of cards()) {
      expect(new Set(marks).size).toBe(marks!.length)
      expect(marks!.length).toBeLessThanOrEqual(MOST_MARKS)
      if (paper === "plastic") expect(wear).toEqual([])
    }
  })
})

describe("describeCard", () => {
  it("says how it was folded", () => {
    expect(describeCard({ pieces, paper: "cream-paper", wear: ["folds"], fold: "half" })).toBe(
      "Cream paper · Folds in half",
    )
  })

  it("names a stamp's ink when a design picked it", () => {
    expect(
      describeCard({
        pieces,
        paper: "cream-paper",
        marks: ["ink-well-read"],
        inks: { "ink-well-read": "purple" },
      }),
    ).toBe("Cream paper · Ink: Well read in purple")
  })

  it("says how a sticker has aged when a design picked it", () => {
    expect(
      describeCard({
        pieces,
        paper: "cream-paper",
        marks: ["sticker-coffee"],
        ages: { "sticker-coffee": "ripped" },
      }),
    ).toBe("Cream paper · Sticker: Powered by coffee, half ripped off")
  })

  it("leaves out a piece that was taken down", () => {
    expect(describeCard({ pieces, paper: "cream-paper", marks: ["gone", "postmark"] })).toBe(
      "Cream paper · Ink: Postmark",
    )
  })

  it("names what's on the card and nothing else", () => {
    expect(describeCard({ pieces, paper: "cream-paper" })).toBe("Cream paper")
    expect(
      describeCard({
        pieces,
        paper: "cloth-paper",
        trim: "gold-trim",
        corners: "leather-corners",
        perforation: "perforation-slits",
        marks: ["wax-seal-orange"],
        wear: ["folds", "dirt"],
        placed: { folds: { x: 4, y: -9 }, dirt: { scale: 70 } },
      }),
    ).toBe(
      "Green cloth · Gold foil · Leather corners · Slits, as on a ticket · Orange wax seal · Folds (4, -9) · Dirt at 70%",
    )
  })
})
