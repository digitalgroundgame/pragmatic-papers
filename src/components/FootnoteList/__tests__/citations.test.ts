import { describe, expect, it } from "vitest"

import { citationId, stampCitations } from "../citations"

const marker = (index: number | null) => ({
  type: "inlineBlock",
  fields: { blockType: "footnote", note: `Note ${index}`, index },
})
const paragraph = (...children: unknown[]) => ({ type: "paragraph", children })
const content = (...children: unknown[]) => ({ root: { type: "root", children } })

describe("citationId", () => {
  it("keeps the first citation's id and letters the rest", () => {
    expect(citationId(3, 1)).toBe("footnote-ref-3")
    expect(citationId(3, 2)).toBe("footnote-ref-3b")
    expect(citationId(3, 27)).toBe("footnote-ref-327")
  })
})

describe("stampCitations", () => {
  it("gives each citation of a source its own anchor, in reading order", () => {
    const first = marker(1)
    const again = marker(1)
    const other = marker(2)
    const third = marker(1)
    const doc = content(paragraph(first, other), paragraph(again), paragraph(paragraph(third)))

    expect(stampCitations(doc)).toEqual({
      1: ["footnote-ref-1", "footnote-ref-1b", "footnote-ref-1c"],
      2: ["footnote-ref-2"],
    })
    expect(first.fields).toHaveProperty("citationId", "footnote-ref-1")
    expect(again.fields).toHaveProperty("citationId", "footnote-ref-1b")
    expect(third.fields).toHaveProperty("citationId", "footnote-ref-1c")
  })

  it("stamps the same ids when run again", () => {
    const doc = content(paragraph(marker(1), marker(1)))
    const once = stampCitations(doc)
    expect(stampCitations(doc)).toEqual(once)
  })

  it("skips markers without an index and other inline blocks", () => {
    const doc = content(
      paragraph(marker(null), { type: "inlineBlock", fields: { blockType: "inlineMathBlock" } }),
    )
    expect(stampCitations(doc)).toEqual({})
  })

  it("returns nothing for missing content", () => {
    expect(stampCitations(undefined)).toEqual({})
    expect(stampCitations(null)).toEqual({})
  })
})
