// @vitest-environment node
import { describe, expect, it } from "vitest"

import { mostRecentPush } from "../mostRecentPush"

describe("mostRecentPush", () => {
  it("shows a dash for a webhook that has never pushed", () => {
    expect(mostRecentPush([])).toBe("-")
    expect(mostRecentPush(undefined)).toBe("-")
  })

  it("names the latest volume pushed", () => {
    const text = mostRecentPush([
      { volumeNumber: 55, timePushed: "2026-12-01T12:00:00.000Z" },
      { volumeNumber: 56, timePushed: "2026-12-08T12:00:00.000Z" },
      { volumeNumber: 54, timePushed: "2026-11-24T12:00:00.000Z" },
    ])
    expect(text).toMatch(/^Vol\. 56 - Dec 8, 2026/)
  })

  it("names a special edition, which has no number", () => {
    const text = mostRecentPush([{ volumeNumber: null, timePushed: "2026-12-08T12:00:00.000Z" }])
    expect(text).toMatch(/^Special edition - Dec 8, 2026/)
  })
})
