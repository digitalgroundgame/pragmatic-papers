import { describe, expect, it } from "vitest"

import { asideField, DEFAULT_ASIDES } from "../aside"
import { PANEL_SOURCES } from "../config"

describe("an aside", () => {
  it("is a blocks field of shared Panel blocks, referenced by slug", () => {
    expect(asideField({})).toMatchObject({
      name: "aside",
      type: "blocks",
      blocks: [],
      blockReferences: ["panel"],
    })
  })

  it("defaults only to panels the block offers", () => {
    const sources = new Set<string>(PANEL_SOURCES.map(({ value }) => value))
    for (const panel of Object.values(DEFAULT_ASIDES).flat()) {
      expect(sources).toContain(panel.source)
    }
  })
})
