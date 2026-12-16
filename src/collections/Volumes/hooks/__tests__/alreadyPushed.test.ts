// @vitest-environment node
import { describe, expect, it } from "vitest"

import { alreadyPushed } from "../alreadyPushed"

describe("alreadyPushed", () => {
  it("matches a push recorded under the volume's number", () => {
    expect(alreadyPushed([{ volumeNumber: 56 }], { id: 1, volumeNumber: 56 })).toBe(true)
  })

  it("matches a push recorded the old way, under the volume's ID", () => {
    expect(alreadyPushed([{ id: "1", volumeNumber: null }], { id: 1, volumeNumber: 56 })).toBe(true)
  })

  it("doesn't take another special edition's push for this one's", () => {
    expect(alreadyPushed([{ volumeNumber: null }], { id: 2, volumeNumber: null })).toBe(false)
  })

  it("is false for a webhook that has pushed nothing", () => {
    expect(alreadyPushed(undefined, { id: 1, volumeNumber: 56 })).toBe(false)
  })
})
