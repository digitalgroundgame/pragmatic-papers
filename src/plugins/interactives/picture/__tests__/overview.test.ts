import { describe, expect, it } from "vitest"

import type { DrilldownAsset, SeatBlockConfig } from "@/plugins/interactives/engine/types"

import { overviewSVG, pictureColor, regionShades } from "../overview"

const seats: SeatBlockConfig = {
  totalFact: "seats",
  groups: [
    { fact: "r", label: "Red", color: "var(--chart-red-3, #e54858)" },
    { fact: "d", label: "Blue", color: "var(--chart-blue-3, #2c86ed)" },
  ],
}

const asset = (regions: NonNullable<DrilldownAsset["payload"]>["regions"]): DrilldownAsset => ({
  viewBox: [0, 0, 100, 50],
  flipY: false,
  paths: [
    {
      id: "a",
      d: "M0 0H50V50Z",
      layer: null,
      parentId: null,
      inset: false,
      label: null,
      facts: {},
    },
    {
      id: "b",
      d: "M50 0H100V50Z",
      layer: null,
      parentId: null,
      inset: false,
      label: null,
      facts: {},
    },
    { id: "a1", d: "M1 1H2V2Z", layer: null, parentId: "a", inset: false, label: null, facts: {} },
    {
      id: "a2",
      d: "M90 40H95V45Z",
      layer: null,
      parentId: "a",
      inset: true,
      label: null,
      facts: {},
    },
    { id: null, d: "M0 0H1", layer: null, parentId: null, inset: false, label: null, facts: {} },
  ],
  payload: {
    schema: "pragmatic-papers/drilldown-map@1",
    regions,
    seats,
  } as DrilldownAsset["payload"],
  payloadError: null,
})

describe("pictureColor", () => {
  it("reads a token's hex fallback, and leaves any other colour alone", () => {
    expect(pictureColor("var(--chart-red-3, #e54858)")).toBe("#e54858")
    expect(pictureColor("#123456")).toBe("#123456")
    expect(pictureColor("var(--border)")).toBe("var(--border)")
  })
})

describe("regionShades", () => {
  it("shades each top-level region by the group with the most seats, null on a tie", () => {
    const shades = regionShades(
      asset([
        { id: "a", facts: { r: "4", d: "2" } },
        { id: "b", facts: { r: "3", d: "3" } },
        { id: "c", facts: { r: "0", d: "1" } },
        { id: "a1", parentId: "a", facts: { r: "9" } },
        { id: "e", facts: { r: "0", d: "0" } },
        { id: "f" },
      ]),
    )
    expect(shades.get("a")?.label).toBe("Red")
    expect(shades.get("b")).toBeNull()
    expect(shades.get("c")?.label).toBe("Blue")
    expect([...shades.keys()]).toEqual(["a", "b", "c"])
  })

  it("is empty without seat groups", () => {
    const bare = asset([{ id: "a", facts: { r: "1" } }])
    expect(regionShades({ ...bare, payload: { ...bare.payload!, seats: undefined } }).size).toBe(0)
    expect(regionShades({ ...bare, payload: null }).size).toBe(0)
  })
})

describe("overviewSVG", () => {
  it("fills each top-level region and its insets, leaving children and decoration out", () => {
    const svg = overviewSVG({
      asset: asset([]),
      fill: (id) => (id === "a" ? "#f00" : null),
      neutral: "#eee",
      border: "#fff",
      width: 200,
    })
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="-3 -3 106 56"/)
    expect(svg).toContain('<path d="M0 0H50V50Z" fill="#f00"/>')
    expect(svg).toContain('<path d="M50 0H100V50Z" fill="#eee"/>')
    // The inset is drawn in its region's fill; the child inside the region is not drawn.
    expect(svg).toContain('<path d="M90 40H95V45Z" fill="#f00"/>')
    expect(svg).not.toContain("M1 1H2V2Z")
    expect(svg).not.toContain('d="M0 0H1"')
    // 1.5 px at 200 px across a 106-unit viewBox.
    expect(svg).toContain('stroke="#fff" stroke-width="0.8"')
    expect(svg).not.toContain("transform")
  })

  it("flips a Y-up map", () => {
    const svg = overviewSVG({
      asset: { ...asset([]), flipY: true },
      fill: () => null,
      neutral: "#eee",
      border: "#fff",
      width: 200,
    })
    expect(svg).toContain('transform="scale(1,-1) translate(0, -50)"')
  })
})
