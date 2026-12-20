import { describe, expect, it } from "vitest"

import {
  boxesCentre,
  cameraViewBox,
  clientToBox,
  fitScale,
  holdCamera,
  lerpCamera,
  panCamera,
  wheelZoomFactor,
  wholeCamera,
  zoomCameraAbout,
} from "@/plugins/interactives/engine/camera"
import type { ViewBox } from "@/plugins/interactives/engine/types"

const BOX: ViewBox = [0, 0, 100, 50]

describe("holdCamera", () => {
  it("keeps the zoom between the whole map and the limit", () => {
    expect(holdCamera({ k: 0.2, cx: 50, cy: 25 }, BOX, 6).k).toBe(1)
    expect(holdCamera({ k: 99, cx: 50, cy: 25 }, BOX, 6).k).toBe(6)
  })

  it("leaves a middle the frame can hold where it is", () => {
    expect(holdCamera({ k: 2, cx: 50, cy: 25 }, BOX, 6)).toEqual({ k: 2, cx: 50, cy: 25 })
  })

  it("pulls a middle the frame cannot hold back to the edge", () => {
    // At 2× the frame is 50 × 25, so its middle can reach 25 from either side and no further.
    expect(holdCamera({ k: 2, cx: 999, cy: -999 }, BOX, 6)).toEqual({ k: 2, cx: 75, cy: 12.5 })
  })
})

describe("cameraViewBox", () => {
  it("hands back the map's own box when nothing is zoomed", () => {
    expect(cameraViewBox({ k: 1, cx: 50, cy: 25 }, BOX)).toEqual(BOX)
  })

  it("cuts the box down around what the camera points at", () => {
    expect(cameraViewBox({ k: 2, cx: 50, cy: 25 }, BOX)).toEqual([25, 12.5, 50, 25])
  })
})

describe("wholeCamera", () => {
  it("points at the middle of the box, all the way out", () => {
    expect(wholeCamera([10, 20, 100, 50])).toEqual({ k: 1, cx: 60, cy: 45 })
  })
})

describe("lerpCamera", () => {
  const from = { k: 1, cx: 0, cy: 0 }
  const to = { k: 3, cx: 100, cy: -50 }

  it("starts and ends where it is told", () => {
    expect(lerpCamera(from, to, 0)).toEqual(from)
    expect(lerpCamera(from, to, 1)).toEqual(to)
  })

  it("moves every number the same share of the way", () => {
    expect(lerpCamera(from, to, 0.5)).toEqual({ k: 2, cx: 50, cy: -25 })
  })
})

describe("fitScale", () => {
  it("letterboxes by the tighter side", () => {
    // 400 px across 100 units is 4; 100 px down 50 units is 2.
    expect(fitScale(BOX, 400, 100)).toBe(2)
  })

  it("answers 1 for a box with no size", () => {
    expect(fitScale([0, 0, 0, 50], 400, 100)).toBe(1)
  })
})

describe("panCamera", () => {
  it("moves the middle by the distance on screen, in drawn units", () => {
    expect(panCamera({ k: 2, cx: 50, cy: 25 }, 20, -10, 4)).toEqual({ k: 2, cx: 55, cy: 22.5 })
  })
})

describe("zoomCameraAbout", () => {
  it("keeps the middle of the frame without a point", () => {
    expect(zoomCameraAbout([25, 12.5, 50, 25], BOX, 4, null)).toEqual({ k: 4, cx: 50, cy: 25 })
  })

  it("keeps a point where it sits in the frame", () => {
    const onScreen: ViewBox = [0, 0, 100, 50]
    const at: [number, number] = [25, 10]
    const cam = zoomCameraAbout(onScreen, BOX, 2, at)
    const after = cameraViewBox(cam, BOX)
    // At 1× the point sat a quarter across and a fifth down; it still does at 2×.
    expect((at[0] - after[0]) / after[2]).toBeCloseTo(0.25)
    expect((at[1] - after[1]) / after[3]).toBeCloseTo(0.2)
  })
})

describe("clientToBox", () => {
  it("reads a client point through the letterbox", () => {
    // A 200 × 200 element holding a 100 × 50 box: 2 px a unit, 50 px of bars above and below.
    const rect = { left: 10, top: 20, width: 200, height: 200 }
    expect(clientToBox(rect, BOX, { x: 10, y: 70 })).toEqual([0, 0])
    expect(clientToBox(rect, BOX, { x: 110, y: 120 })).toEqual([50, 25])
  })

  it("answers null for an element with no size", () => {
    expect(clientToBox({ left: 0, top: 0, width: 0, height: 10 }, BOX, { x: 0, y: 0 })).toBeNull()
  })
})

describe("boxesCentre", () => {
  it("takes the middle of everything the boxes cover", () => {
    expect(
      boxesCentre([
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 30, y: 20, width: 10, height: 10 },
      ]),
    ).toEqual([20, 15])
  })

  it("skips boxes with no size, and answers null when none are left", () => {
    expect(boxesCentre([{ x: 99, y: 99, width: 0, height: 5 }, undefined, null])).toBeNull()
    expect(
      boxesCentre([
        { x: 99, y: 99, width: 0, height: 5 },
        { x: 0, y: 0, width: 4, height: 2 },
      ]),
    ).toEqual([2, 1])
  })
})

describe("wheelZoomFactor", () => {
  it("zooms in for travel up and out for travel down, by the same ratio", () => {
    const inward = wheelZoomFactor(-100, 0, 800)
    expect(inward).toBeGreaterThan(1)
    expect(wheelZoomFactor(100, 0, 800)).toBeCloseTo(1 / inward)
  })

  it("counts a line as 16 px and a page as the viewport's height", () => {
    expect(wheelZoomFactor(1, 1, 800)).toBeCloseTo(wheelZoomFactor(16, 0, 800))
    expect(wheelZoomFactor(1, 2, 800)).toBeCloseTo(wheelZoomFactor(800, 0, 800))
  })
})
