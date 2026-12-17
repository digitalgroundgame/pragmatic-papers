import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { HOVER_CLEAR_MS, HOVER_SWITCH_MS, HoverIntent, partitionMarks } from "../hover"

describe("HoverIntent", () => {
  let applied: [string, string | null, { x: number; y: number } | null][]
  let hover: HoverIntent<string>

  beforeEach(() => {
    vi.useFakeTimers()
    applied = []
    hover = new HoverIntent<string>((target, id, point) => {
      // `current` already names the region when the drawing runs.
      expect(hover.current).toBe(id)
      applied.push([target, id, point])
    })
  })
  afterEach(() => vi.useRealTimers())

  it("lights the first region of a sweep at once", () => {
    hover.request("map", "west", { x: 1, y: 2 })
    expect(applied).toEqual([["map", "west", { x: 1, y: 2 }]])
    expect(hover.current).toBe("west")
  })

  it("holds a change of region for the switch delay", () => {
    hover.request("map", "west", null)
    hover.request("map", "east", { x: 5, y: 5 })
    vi.advanceTimersByTime(HOVER_SWITCH_MS - 1)
    expect(hover.current).toBe("west")
    vi.advanceTimersByTime(1)
    expect(hover.current).toBe("east")
    expect(applied.at(-1)).toEqual(["map", "east", { x: 5, y: 5 }])
  })

  it("forgives a seam: going back before the delay cancels the change", () => {
    hover.request("map", "west", null)
    hover.request("map", "east", null)
    hover.request("map", "west", null)
    vi.advanceTimersByTime(HOVER_CLEAR_MS * 2)
    expect(applied).toHaveLength(1)
    expect(hover.current).toBe("west")
  })

  it("waits longer to let go than to switch", () => {
    hover.request("map", "west", null)
    hover.request("map", null, null)
    vi.advanceTimersByTime(HOVER_SWITCH_MS)
    expect(hover.current).toBe("west")
    vi.advanceTimersByTime(HOVER_CLEAR_MS - HOVER_SWITCH_MS)
    expect(hover.current).toBeNull()
  })

  it("lands a pending change under the pointer's latest place without restarting the timer", () => {
    hover.request("map", "west", null)
    hover.request("map", "east", { x: 0, y: 0 })
    vi.advanceTimersByTime(HOVER_SWITCH_MS / 2)
    hover.request("map", "east", { x: 3, y: 3 })
    hover.movePointer({ x: 9, y: 9 })
    vi.advanceTimersByTime(HOVER_SWITCH_MS / 2)
    expect(applied.at(-1)).toEqual(["map", "east", { x: 9, y: 9 }])
  })

  it("ends a hover at once, and only when there is one", () => {
    hover.end("map")
    expect(applied).toHaveLength(0)
    hover.request("map", "west", null)
    hover.request("map", "east", null)
    hover.end("map")
    vi.advanceTimersByTime(HOVER_CLEAR_MS)
    expect(applied.at(-1)).toEqual(["map", null, null])
    expect(hover.current).toBeNull()
  })

  it("forgets without drawing on reset, and draws nothing after dispose", () => {
    hover.request("map", "west", null)
    hover.request("map", "east", null)
    hover.reset()
    expect(hover.current).toBeNull()
    hover.request("map", "west", null)
    hover.request("map", "east", null)
    hover.dispose()
    vi.advanceTimersByTime(HOVER_CLEAR_MS)
    expect(applied.map(([, id]) => id)).toEqual(["west", "west"])
  })
})

describe("partitionMarks", () => {
  const square = (size: number): Float64Array =>
    Float64Array.from([0, 0, size, 0, size, size, 0, size])

  it("outlines a part big enough on screen and dots one that isn't", () => {
    const big = square(10)
    const small = square(1)
    // At 2 px a unit the big part is 20 px across and the small one 2 px.
    expect(partitionMarks([big, small], 2)).toEqual({ outline: [big], tiny: [small] })
  })

  it("measures a part by its longer side", () => {
    const thin = Float64Array.from([0, 0, 13, 0, 13, 1, 0, 1])
    expect(partitionMarks([thin], 1, 12).outline).toEqual([thin])
  })
})
