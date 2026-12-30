import { describe, expect, it } from "vitest"

import { isGone, shouldEnhance } from "../helpers/snapshotFreshness"

describe("shouldEnhance", () => {
  it("enhances only snapshots that fetched successfully", () => {
    expect(shouldEnhance({ status: "ok" })).toBe(true)
    expect(shouldEnhance({ status: "not_found" })).toBe(false)
    expect(shouldEnhance({})).toBe(false)
    expect(shouldEnhance(null)).toBe(false)
    expect(shouldEnhance(undefined)).toBe(false)
  })
})

describe("isGone", () => {
  it("is the platform's word on the post, not a failure to answer", () => {
    expect(isGone({ status: "not_found" })).toBe(true)
    expect(isGone({ status: "forbidden" })).toBe(true)
    expect(isGone({ status: "ok" })).toBe(false)
    expect(isGone({ status: "error" })).toBe(false)
    expect(isGone({ status: "timeout" })).toBe(false)
    expect(isGone(null)).toBe(false)
  })
})
