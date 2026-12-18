// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  BLOCK_PX,
  BLOCK_PX_COMPACT,
  BLOCK_SCALE_HOVER,
  BLOCK_SCALE_SELECTED,
  blockContext,
  blockIn,
  blockScale,
  BlockScaler,
  blockWidthPx,
  buildBlock,
  parseAnchor,
  seatTotal,
  toAnchor,
} from "../blocks"
import type { SeatBlockConfig } from "../types"

const seats: SeatBlockConfig = {
  totalFact: "seats",
  groups: [
    { fact: "r", color: "red", label: "R" },
    { fact: "d", color: "blue", label: "D" },
  ],
  labelFact: "name",
}
const ctx = blockContext(seats, { compact: false, unitsPerPx: 1, k: 100 })
const facts = { seats: "6", r: "3", d: "2", name: " SCOTUS " }

describe("blockContext", () => {
  it("sizes squares in map units from the px edge", () => {
    expect(ctx.e).toBe(BLOCK_PX)
    expect(blockContext(seats, { compact: true, unitsPerPx: 2, k: 0 }).e).toBe(BLOCK_PX_COMPACT * 2)
    expect(ctx.pitch).toBeGreaterThan(ctx.e)
  })
})

describe("seatTotal and blockWidthPx", () => {
  it("reads the total, and 0 for one that isn't a positive number", () => {
    expect(seatTotal(seats, facts)).toBe(6)
    expect(seatTotal(seats, { seats: "0" })).toBe(0)
    expect(seatTotal(seats, { seats: "many" })).toBe(0)
    expect(seatTotal(seats, undefined)).toBe(0)
  })

  it("grows with columns, and never narrower than the label", () => {
    const four = blockWidthPx(seats, { seats: "4" }, false)
    const forty = blockWidthPx(seats, { seats: "40" }, false)
    expect(forty).toBeGreaterThan(four)
    // One column is narrower than the label it carries.
    expect(four).toBeCloseTo(BLOCK_PX * 3.2)
    // Compact drops the label.
    expect(blockWidthPx(seats, { seats: "4" }, true)).toBe(BLOCK_PX_COMPACT)
    expect(blockWidthPx(seats, { seats: "0" }, false)).toBe(0)
  })
})

describe("buildBlock", () => {
  const build = (over: Partial<Parameters<typeof buildBlock>[0]> = {}) =>
    buildBlock({ id: "scotus", facts, anchor: [50, 40], flipY: false, plinth: false, ...over }, ctx)

  it("draws a square a seat, the unfilled ones vacant", () => {
    const block = build()!
    expect(block).toHaveAttribute("data-region-id", "scotus")
    const filled = block.querySelectorAll('rect[data-block-seat="filled"]')
    expect(filled).toHaveLength(5)
    expect((filled[0] as SVGRectElement).style.fill).toBe("red")
    expect((filled[4] as SVGRectElement).style.fill).toBe("blue")
    expect(block.querySelectorAll('rect[data-block-seat="vacant"]')).toHaveLength(1)
  })

  it("never drops a member when the groups add up past the total", () => {
    const block = build({ facts: { seats: "2", r: "3", d: "1" } })!
    expect(block.querySelectorAll("rect[data-block-seat]")).toHaveLength(4)
  })

  it("labels the block with the trimmed fact, but not when compact", () => {
    expect(build()!.querySelector("text[data-block-label]")).toHaveTextContent("SCOTUS")
    const compact = blockContext(seats, { compact: true, unitsPerPx: 1, k: 100 })
    const block = buildBlock(
      { id: "scotus", facts, anchor: [50, 40], flipY: false, plinth: false },
      compact,
    )!
    expect(block.querySelectorAll("text[data-block-label]")).toHaveLength(0)
  })

  it("nudges a label that starts with a 1", () => {
    const block = build({ facts: { ...facts, name: "11th" } })!
    expect(Number(block.querySelector("text")!.getAttribute("x"))).toBeLessThan(0)
  })

  it("adds a plinth only when asked", () => {
    expect(build()!.querySelectorAll("rect[data-block-plinth]")).toHaveLength(0)
    expect(build({ plinth: true })!.querySelectorAll("rect[data-block-plinth]")).toHaveLength(1)
    expect(build()!.querySelectorAll("rect[data-block-hit]")).toHaveLength(1)
  })

  it("centres on the anchor, flipping geographic Y onto the screen", () => {
    const ys = (b: SVGGElement) =>
      [...b.querySelectorAll("rect[data-block-seat]")].map((r) => Number(r.getAttribute("y")))
    const mid = (v: number[]) => (Math.min(...v) + Math.max(...v) + ctx.e) / 2
    expect(mid(ys(build({ facts: { seats: "4", r: "4" } })!))).toBeCloseTo(40)
    expect(mid(ys(build({ facts: { seats: "4", r: "4" }, flipY: true })!))).toBeCloseTo(100 - 40)
  })

  it("draws nothing for a region with no seats", () => {
    expect(build({ facts: { seats: "0" } })).toBeNull()
  })

  it("is found again by its region id", () => {
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g")
    group.appendChild(build({ id: 'a"b' })!)
    expect(blockIn(group, 'a"b')).toBe(group.firstChild)
    expect(blockIn(group, "c")).toBeNull()
  })
})

describe("blockScale", () => {
  it("swells the selected block more than the hovered one", () => {
    expect(blockScale(true, false, false)).toBe(BLOCK_SCALE_SELECTED)
    expect(blockScale(false, true, false)).toBe(BLOCK_SCALE_HOVER)
    expect(blockScale(false, false, false)).toBe(1)
  })

  it("keeps the gutter's own parent still, unless it is hovered", () => {
    expect(blockScale(true, false, true)).toBe(1)
    expect(blockScale(true, true, true)).toBe(BLOCK_SCALE_HOVER)
  })
})

describe("BlockScaler", () => {
  afterEach(() => vi.useRealTimers())
  const block = () =>
    buildBlock(
      { id: "a", facts: { seats: "2", r: "2" }, anchor: [0, 0], flipY: false, plinth: false },
      ctx,
    )!
  const transformOf = (b: SVGGElement) =>
    (b.querySelector("rect[data-block-seat]") as SVGRectElement).style.transform

  it("eases the squares to the target over a few frames", () => {
    vi.useFakeTimers()
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => setTimeout(cb, 16))
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id))
    const scaler = new BlockScaler()
    const b = block()
    scaler.animate(b, 1.5)
    expect(scaler.scaleOf(b)).toBe(1)
    vi.advanceTimersByTime(48)
    expect(scaler.scaleOf(b)).toBeGreaterThan(1)
    expect(scaler.scaleOf(b)).toBeLessThan(1.5)
    vi.advanceTimersByTime(200)
    expect(scaler.scaleOf(b)).toBe(1.5)
    expect(transformOf(b)).toBe("scale(1.5)")
    // Back to 1 clears the transform rather than writing scale(1).
    scaler.animate(b, 1)
    vi.advanceTimersByTime(200)
    expect(transformOf(b)).toBe("")
    vi.unstubAllGlobals()
  })

  it("jumps straight there for a reader who asked for reduced motion", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    const scaler = new BlockScaler()
    const b = block()
    scaler.animate(b, BLOCK_SCALE_HOVER)
    expect(scaler.scaleOf(b)).toBe(BLOCK_SCALE_HOVER)
    vi.unstubAllGlobals()
  })
})

describe("toAnchor and parseAnchor", () => {
  it("accepts two finite numbers only", () => {
    expect(toAnchor([1, 2])).toEqual([1, 2])
    expect(toAnchor([1])).toBeNull()
    expect(toAnchor([1, Number.NaN])).toBeNull()
    expect(toAnchor(undefined)).toBeNull()
  })

  it("parses comma or space separated pairs", () => {
    expect(parseAnchor("3,4")).toEqual([3, 4])
    expect(parseAnchor(" 3  4 ".trim())).toEqual([3, 4])
    expect(parseAnchor("3,x")).toBeNull()
    expect(parseAnchor("1,2,3")).toBeNull()
    expect(parseAnchor(undefined)).toBeNull()
  })
})
