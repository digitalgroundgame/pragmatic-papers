import { describe, expect, it } from "vitest"

import { CARD_MARKS, CARD_PAPERS, type CardDesign } from "../cardLayers"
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

  it("never repeats a mark or wears plastic", () => {
    for (const { paper, marks, wear } of cards()) {
      expect(new Set(marks).size).toBe(marks!.length)
      expect(marks!.length).toBeLessThanOrEqual(3)
      if (paper === "plastic") expect(wear).toEqual([])
    }
  })
})

describe("describeCard", () => {
  it("names what's on the card and nothing else", () => {
    expect(describeCard({ paper: "cream" })).toBe("Cream paper")
    expect(
      describeCard({
        paper: "cloth",
        trim: "gold",
        corners: "leather",
        perforation: "slits",
        marks: ["waxOrange"],
        wear: ["folds"],
      }),
    ).toBe(
      "Green cloth · Gold foil · Leather corners · Slits, as on a ticket · Orange wax seal · Folds",
    )
  })
})
