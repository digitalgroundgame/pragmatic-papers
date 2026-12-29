import { describe, expect, it } from "vitest"

import { CARD_MARKS, CARD_PAPERS, type CardDesign, markOf, paperOf } from "../cardDesign"
import { describeCard, randomCard } from "../randomCard"

/** The same numbers every run, spread evenly. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

const cards = () => {
  const random = seeded(7)
  return Array.from({ length: 600 }, () => randomCard(random))
}

describe("randomCard", () => {
  it("deals every paper and mark, with and without each other layer", () => {
    const dealt = cards()
    const all = (of: (card: CardDesign) => unknown) => new Set(dealt.flatMap(of))
    expect(all(({ paper }) => paper).size).toBe(Object.keys(CARD_PAPERS).length)
    expect(all(({ marks }) => marks).size).toBe(Object.keys(CARD_MARKS).length)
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
      expect(Object.keys(inks!)).toEqual(marks!.filter((mark) => markOf(mark).ink))
      expect(Object.keys(ages!)).toEqual(marks!.filter((mark) => markOf(mark).kind === "stuck"))
    }
  })

  it("deals white ink on dark paper only", () => {
    const white = cards().filter(({ inks }) => Object.values(inks!).includes("white"))
    expect(white.length).toBeGreaterThan(0)
    for (const card of white) expect(paperOf(card).theme).toBe("dark")
  })

  it("deals no ink that its paper hides", () => {
    for (const card of cards())
      for (const ink of Object.values(card.inks!))
        expect(paperOf(card).hides ?? []).not.toContain(ink)
    expect(cards().some(({ paper }) => paper === "cloth")).toBe(true)
  })

  it("never repeats a mark or wears plastic", () => {
    for (const { paper, marks, wear } of cards()) {
      expect(new Set(marks).size).toBe(marks!.length)
      expect(marks!.length).toBeLessThanOrEqual(3)
      if (paper === "plastic") expect(wear).toEqual([])
    }
  })
})

describe("describeCard", () => {
  it("says how it was folded", () => {
    expect(describeCard({ paper: "cream", wear: ["folds"], fold: "half" })).toBe(
      "Cream paper · Folds in half",
    )
  })

  it("names a stamp's ink when a design picked it", () => {
    expect(
      describeCard({ paper: "cream", marks: ["wellRead"], inks: { wellRead: "purple" } }),
    ).toBe("Cream paper · Ink: Well read in purple")
  })

  it("says how a sticker has aged when a design picked it", () => {
    expect(describeCard({ paper: "cream", marks: ["coffee"], ages: { coffee: "ripped" } })).toBe(
      "Cream paper · Sticker: Powered by coffee, half ripped off",
    )
  })

  it("names what's on the card and nothing else", () => {
    expect(describeCard({ paper: "cream" })).toBe("Cream paper")
    expect(
      describeCard({
        paper: "cloth",
        trim: "gold",
        corners: "leather",
        perforation: "slits",
        marks: ["waxOrange"],
        wear: ["folds", "dirt"],
        placed: { folds: { x: 4, y: -9 }, dirt: { scale: 70 } },
      }),
    ).toBe(
      "Green cloth · Gold foil · Leather corners · Slits, as on a ticket · Orange wax seal · Folds (4, -9) · Dirt at 70%",
    )
  })
})
