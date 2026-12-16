// @vitest-environment node
import type { FieldHookArgs } from "payload"
import { describe, expect, it } from "vitest"

import { clearSpecialEditionNumber, validateVolumeNumber } from "../volumeNumber"

const validate = (value: number | null | undefined, slug?: string) =>
  validateVolumeNumber(value, { siblingData: { slug } } as unknown as Parameters<
    typeof validateVolumeNumber
  >[1])

const clear = (value: number | null, slug?: string) =>
  clearSpecialEditionNumber({ value, siblingData: { slug } } as unknown as FieldHookArgs)

describe("validateVolumeNumber", () => {
  it("accepts a numbered volume's number", () => {
    expect(validate(56, "56")).toBe(true)
  })

  it("requires a number of a volume whose slug is a number, or not set yet", () => {
    expect(validate(null, "56")).toMatch(/needs a number/)
    expect(validate(undefined)).toMatch(/needs a number/)
  })

  it("lets a special edition go without one", () => {
    expect(validate(null, "information-warfare")).toBe(true)
  })
})

describe("clearSpecialEditionNumber", () => {
  it("keeps a numbered volume's number", () => {
    expect(clear(56, "56")).toBe(56)
  })

  it("clears a special edition's number", () => {
    expect(clear(27, "information-warfare")).toBeNull()
  })
})
