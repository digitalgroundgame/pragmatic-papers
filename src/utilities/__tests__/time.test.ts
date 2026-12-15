import { describe, expect, it } from "vitest"

import { DAY_MS, HOUR_MS, WEEK_MS } from "../time"

describe("time spans", () => {
  it("builds each span from the one below it", () => {
    expect(HOUR_MS).toBe(3_600_000)
    expect(DAY_MS).toBe(24 * HOUR_MS)
    expect(WEEK_MS).toBe(7 * DAY_MS)
  })

  it("matches Date arithmetic across a day", () => {
    const start = Date.UTC(2026, 0, 1)
    expect(new Date(start + DAY_MS).toISOString()).toBe("2026-01-02T00:00:00.000Z")
    expect(new Date(start + WEEK_MS).toISOString()).toBe("2026-01-08T00:00:00.000Z")
  })
})
