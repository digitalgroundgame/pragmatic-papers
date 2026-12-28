import { describe, expect, it } from "vitest"

import { formatCount } from "../formatCount"

describe("formatCount", () => {
  it.each([
    [7, "7"],
    [999, "999"],
    [1000, "1K"],
    [1234, "1.2K"],
    [56_789, "56.8K"],
    [3_000_000, "3M"],
  ])("shortens %d to %s", (count, text) => {
    expect(formatCount(count)).toBe(text)
  })
})
