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

  it("ends an article with panels that need no topic", () => {
    // An article page passes no topic, so a topic's panels would leave themselves out.
    const sources = DEFAULT_ASIDES.article.map(({ source }) => source)
    expect(sources.length).toBeGreaterThan(0)
    expect(sources).not.toContain("relatedTopics")
    expect(sources).not.toContain("contributors")
  })
})

describe("the panels a page under a section shows", () => {
  const own = [{ source: "mostRead" }]
  const section = [{ source: "topics" }]
  const defaults = [{ source: "searchTips" }]

  it("are its own once it has customized them", () => {
    expect(inheritedAside(own, { aside: section }, defaults)).toBe(own)
  })

  it("are none when it has customized them away", () => {
    expect(inheritedAside([], { aside: section }, defaults)).toEqual([])
  })

  it("are its section page's template while it inherits", () => {
    expect(inheritedAside(null, { aside: section }, defaults)).toBe(section)
  })

  it("are none when the published section page's template is empty", () => {
    expect(inheritedAside(null, { aside: [] }, defaults)).toEqual([])
    expect(inheritedAside(null, {}, defaults)).toEqual([])
  })

  it("are the defaults until the section page is published", () => {
    expect(inheritedAside(null, null, defaults)).toBe(defaults)
    expect(inheritedAside(null, undefined, defaults)).toBe(defaults)
  })
})
