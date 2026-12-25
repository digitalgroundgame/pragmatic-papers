import { describe, expect, it } from "vitest"

import { focalPosition } from "../focalPosition"

describe("focalPosition", () => {
  it("is the focal point in percent, an edge included", () => {
    expect(focalPosition({ focalX: 20, focalY: 75 })).toBe("20% 75%")
    expect(focalPosition({ focalX: 0, focalY: 0 })).toBe("0% 0%")
  })

  it("is left to the browser without a whole focal point", () => {
    expect(focalPosition({ focalX: 20, focalY: null })).toBeUndefined()
    expect(focalPosition({})).toBeUndefined()
    expect(focalPosition(null)).toBeUndefined()
  })
})
