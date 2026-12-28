import { describe, expect, it } from "vitest"

import {
  CLUSTER_GAP_PX,
  type ClusterBox,
  clusterOf,
  dragTarget,
  layoutCluster,
  type MeasuredMember,
  placeCluster,
} from "../cluster"
import type { SeatCluster } from "../types"

const box = (id: string, width: number, height = 10): ClusterBox => ({ id, width, height })
const spacing = { gap: 4, rowGap: 6, align: "left" as const }

/** Top-left of one member, which is all any of these assertions are about. */
const at = (
  placement: ReturnType<typeof layoutCluster>,
  id: string,
): readonly [number, number] | undefined => placement.at.get(id)

describe("layoutCluster", () => {
  it("runs a row left to right with the gap between each", () => {
    const out = layoutCluster([[box("a", 10), box("b", 20), box("c", 5)]], spacing)
    expect(at(out, "a")).toEqual([0, 0])
    expect(at(out, "b")).toEqual([14, 0])
    expect(at(out, "c")).toEqual([38, 0])
    // 10 + 20 + 5, and two gaps between the three.
    expect(out.width).toBe(43)
    expect(out.height).toBe(10)
  })

  it("stacks rows by the tallest member in each, plus the row gap", () => {
    const out = layoutCluster([[box("a", 10, 8)], [box("b", 10, 20)], [box("c", 10, 5)]], spacing)
    expect(at(out, "a")?.[1]).toBe(0)
    expect(at(out, "b")?.[1]).toBe(14)
    expect(at(out, "c")?.[1]).toBe(40)
    expect(out.height).toBe(45)
  })

  it("centres a row's members on each other rather than on their tops", () => {
    const out = layoutCluster([[box("tall", 10, 30), box("short", 10, 10)]], spacing)
    expect(at(out, "tall")?.[1]).toBe(0)
    expect(at(out, "short")?.[1]).toBe(10)
  })

  it("aligns a narrow row against the widest one", () => {
    const rows = [[box("solo", 20)], [box("a", 20), box("b", 20)]]
    expect(at(layoutCluster(rows, { ...spacing, align: "left" }), "solo")).toEqual([0, 0])
    expect(at(layoutCluster(rows, { ...spacing, align: "center" }), "solo")).toEqual([12, 0])
    // What the Supreme Court does over the three courts beneath it: same right-hand edge.
    expect(at(layoutCluster(rows, { ...spacing, align: "right" }), "solo")).toEqual([24, 0])
  })

  it("is unmoved by a row with nothing in it", () => {
    const withGap = layoutCluster([[box("a", 10)], [], [box("b", 10)]], spacing)
    const without = layoutCluster([[box("a", 10)], [box("b", 10)]], spacing)
    expect(at(withGap, "b")).toEqual(at(without, "b"))
    expect(withGap.height).toBe(without.height)
  })

  it("has no size when there is nothing to place", () => {
    const out = layoutCluster([], spacing)
    expect(out.at.size).toBe(0)
    expect(out.width).toBe(0)
    expect(out.height).toBe(0)
  })

  it("scales with the gap, which is how the group holds its shape as the map shrinks", () => {
    const rows = [[box("a", 10), box("b", 10)]]
    const wide = layoutCluster(rows, { ...spacing, gap: 40 })
    const narrow = layoutCluster(rows, { ...spacing, gap: 4 })
    expect(at(wide, "b")?.[0]).toBe(50)
    expect(at(narrow, "b")?.[0]).toBe(14)
  })
})

const courts: SeatCluster = { anchor: "scotus", rows: [["scotus"], ["cit", "cfc"]] }
const other: SeatCluster = { anchor: "x", rows: [["x", "cit"]] }

describe("clusterOf and dragTarget", () => {
  it("finds the first cluster that names a block", () => {
    expect(clusterOf([courts, other], "cit")).toBe(courts)
    expect(clusterOf([courts, other], "x")).toBe(other)
    expect(clusterOf([courts], "alone")).toBeNull()
    expect(clusterOf(undefined, "cit")).toBeNull()
  })

  it("moves a cluster from its anchor member, and a loose block on its own", () => {
    expect(dragTarget([courts], "cfc")).toBe("scotus")
    expect(dragTarget([courts], "scotus")).toBe("scotus")
    expect(dragTarget([courts], "alone")).toBe("alone")
  })
})

describe("placeCluster", () => {
  // Each block's box sits 5 left of and 5 above its anchor.
  const member = (id: string, width: number, height = 10): MeasuredMember => ({
    box: { id, width, height },
    offX: -5,
    offY: -5,
  })
  const members = new Map([
    ["scotus", member("scotus", 10)],
    ["cit", member("cit", 10)],
    ["cfc", member("cfc", 10)],
  ])
  const frame = { render: [0, 0, 1000, 1000], unitsPerPx: 1 }

  it("hangs the group from the anchor member's own position", () => {
    const out = placeCluster(courts, members, [500, 500], frame)
    expect(out.get("scotus")).toEqual([500, 500])
    // Second row: two 10-wide blocks and a gap, centred under the 10-wide first row.
    const rowWidth = 20 + CLUSTER_GAP_PX
    const left = 500 - 5 + (10 - rowWidth) / 2
    expect(out.get("cit")).toEqual([left + 5, 500 + 10 + CLUSTER_GAP_PX])
    expect(out.get("cfc")).toEqual([left + 10 + CLUSTER_GAP_PX + 5, 500 + 10 + CLUSTER_GAP_PX])
  })

  it("scales the px gaps by the units a px is worth", () => {
    const out = placeCluster({ ...courts, gap: 4 }, members, [500, 500], {
      render: frame.render,
      unitsPerPx: 2,
    })
    expect(out.get("cit")![1] - out.get("scotus")![1]).toBe(10 + 8)
  })

  it("pulls a group the anchor would push off the frame back inside it", () => {
    const out = placeCluster({ ...courts, edgeMargin: 10 }, members, [0, 0], frame)
    const xs = [...out.values()].map(([x]) => x - 5)
    const ys = [...out.values()].map(([, y]) => y - 5)
    expect(Math.min(...xs)).toBe(10)
    expect(Math.min(...ys)).toBe(10)
  })

  it("places nothing without the anchor member's measurement", () => {
    const rest = new Map([...members].filter(([id]) => id !== "scotus"))
    expect(placeCluster(courts, rest, [500, 500], frame).size).toBe(0)
  })

  it("leaves out members that weren't measured", () => {
    const some = new Map([...members].filter(([id]) => id !== "cfc"))
    const out = placeCluster(courts, some, [500, 500], frame)
    expect([...out.keys()].sort()).toEqual(["cit", "scotus"])
  })
})
