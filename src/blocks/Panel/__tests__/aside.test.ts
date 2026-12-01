import { describe, expect, it } from "vitest"

import { asideField, DEFAULT_ASIDES, inheritedAside } from "../aside"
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

describe("the panels a page under a section shows", () => {
  const own = [{ source: "mostRead" }]
  const section = [{ source: "topics" }]
  const defaults = [{ source: "searchTips" }]

  it("are its own when it has any", () => {
    expect(inheritedAside(own, { aside: section }, defaults)).toBe(own)
  })

  it("are its section page's template when it has none", () => {
    expect(inheritedAside([], { aside: section }, defaults)).toBe(section)
    expect(inheritedAside(null, { aside: section }, defaults)).toBe(section)
  })

  it("are none when the published section page's template is empty", () => {
    expect(inheritedAside([], { aside: [] }, defaults)).toEqual([])
    expect(inheritedAside([], {}, defaults)).toEqual([])
  })

  it("are the defaults until the section page is published", () => {
    expect(inheritedAside([], null, defaults)).toBe(defaults)
    expect(inheritedAside(undefined, undefined, defaults)).toBe(defaults)
  })
})
