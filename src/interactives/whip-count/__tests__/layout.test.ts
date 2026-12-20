import { describe, expect, it } from "vitest"

import { whipCountData } from "@/stories/fixtures/whipCount"

import { backingDetail, barGeometry, whipCountLayout } from "../layout"
import type { WhipCountData } from "../model"

describe("whipCountLayout", () => {
  const layout = whipCountLayout(whipCountData)

  it("counts the voters, the majority and where its line falls", () => {
    expect(layout.voters).toHaveLength(9)
    expect(layout.majority).toBe(5)
    expect(layout.majorityAt).toBeCloseTo(5 / 9)
    expect(layout.winLine).toBe("5 of 9 votes to win")
    expect(layout.committed).toBe(5)
  })

  it("gives each candidate their totals, colour, detail and forecast", () => {
    expect(
      layout.sides.map(({ candidate, backs, leans, color, detail }) => ({
        id: candidate.id,
        backs,
        leans,
        color,
        detail,
      })),
    ).toEqual([
      {
        id: "hale",
        backs: 3,
        leans: 1,
        color: "var(--chart-blue-4)",
        detail: "backing, plus 1 leaning",
      },
      { id: "ortiz", backs: 2, leans: 0, color: "var(--chart-red-4)", detail: "publicly backing" },
    ])
    expect(layout.sides[0]?.forecast).toBeNull()
    expect(layout.sides[1]?.forecast).toMatchObject({ refusals: 1, total: 3 })
  })

  it("draws one tick a voter in bar order, the undeclared unclaimed", () => {
    expect(layout.ticks).toHaveLength(layout.voters.length)
    expect(layout.ticks.map((t) => t.group.stance)).toEqual([
      "backs",
      "backs",
      "backs",
      "leans",
      "open",
      "opposes",
      "undeclared",
      "backs",
      "backs",
    ])
    expect(layout.ticks.filter((t) => t.unclaimed).map((t) => t.group.stance)).toEqual([
      "undeclared",
    ])
    expect(layout.ticks[3]?.paint).toEqual({ color: "var(--chart-blue-4)", opacity: 0.55 })
  })

  it("keeps the legend in the public groups' order", () => {
    expect(layout.groups.map((g) => g.key)).toEqual([
      "backs:hale",
      "leans:hale",
      "undeclared",
      "open",
      "opposes:hale",
      "backs:ortiz",
    ])
  })

  it("gives a third candidate ink and no forecast", () => {
    const three: WhipCountData = {
      ...whipCountData,
      candidates: [
        ...whipCountData.candidates,
        { id: "third", name: "Third Person", short: "Third" },
      ],
    }
    const { sides } = whipCountLayout(three)
    expect(sides).toHaveLength(3)
    expect(sides[2]).toMatchObject({ backs: 0, color: "var(--foreground)", forecast: null })
    expect(sides.every((s) => s.forecast === null)).toBe(true)
  })

  it("puts the line at the top of an empty count", () => {
    const empty = whipCountLayout({ ...whipCountData, members: [] })
    expect(empty.majority).toBe(1)
    expect(empty.majorityAt).toBe(1)
    expect(empty.ticks).toEqual([])
  })
})

describe("backingDetail", () => {
  it("names the leaning only when there are some", () => {
    expect(backingDetail(0)).toBe("publicly backing")
    expect(backingDetail(2)).toBe("backing, plus 2 leaning")
  })
})

describe("barGeometry", () => {
  it("spaces equal ticks across the width and centres the line in the majority's gap", () => {
    const bar = barGeometry(4, 3, 100, 4)
    expect(bar.tick).toBe(22)
    expect(bar.x(0)).toBe(0)
    expect(bar.x(3)).toBe(78)
    expect(bar.x(3) + bar.tick).toBe(100)
    expect(bar.line).toBe(76)
  })
})
