import { describe, expect, it } from "vitest"

import { docInBlock, summarizeBlock, summarizeColumn, summarizeRichText } from "../summaries"

const paragraph = (text: string) => ({
  type: "paragraph",
  children: text ? [{ type: "text", text }] : [],
})
const nested = (fields: Record<string, unknown>) => ({ type: "block", fields })
const richText = (...children: unknown[]) => ({ root: { type: "root", children } })

describe("summarizeRichText", () => {
  it("takes the first line that has text, then names the blocks", () => {
    expect(
      summarizeRichText(
        richText(
          paragraph(""),
          paragraph("Hello there"),
          paragraph("Second line"),
          nested({ blockType: "merch", heading: "Support us" }),
          nested({ blockType: "newsletterSignup" }),
        ),
      ),
    ).toBe("Hello there + Merch (Support us) + Newsletter Signup")
  })

  it("takes a list's first item, and keeps words apart at a line break", () => {
    const item = (text: string) => ({ type: "listitem", children: [{ type: "text", text }] })
    expect(
      summarizeRichText(richText({ type: "list", children: [item("Apples"), item("Pears")] })),
    ).toBe("Apples")
    const children = [
      { type: "text", text: "One" },
      { type: "linebreak" },
      { type: "link", children: [{ type: "text", text: "two" }] },
    ]
    expect(summarizeRichText(richText({ type: "paragraph", children }))).toBe("One two")
  })

  it("cuts long text at a word", () => {
    expect(summarizeRichText(richText(paragraph("word ".repeat(20))))).toBe(
      `${"word ".repeat(9).trim()}…`,
    )
  })

  it("is empty for a field nobody has filled", () => {
    expect(summarizeRichText(undefined)).toBe("")
    expect(summarizeRichText(richText(paragraph("")))).toBe("")
  })
})

describe("summarizeColumn", () => {
  it("leads with the column's size", () => {
    expect(summarizeColumn({ size: "twoThirds", richText: richText(paragraph("Hi")) })).toBe(
      "Two thirds: Hi",
    )
  })

  it("says when a column is empty, and survives a row with no data yet", () => {
    expect(summarizeColumn({ size: "half" })).toBe("Half: Empty")
    expect(summarizeColumn(undefined)).toBe("")
  })
})

describe("summarizeBlock", () => {
  it.each([
    [{ blockType: "content" }, "No columns"],
    [{ blockType: "content", columns: [{ richText: richText(paragraph("Only")) }] }, "Only"],
    [
      { blockType: "content", columns: [{ richText: richText(paragraph("Left")) }, {}] },
      "2 columns: Left | Empty",
    ],
    [
      {
        blockType: "cta",
        richText: richText(paragraph("Write for us")),
        links: [{ link: { label: "Send a pitch" } }, { link: {} }],
      },
      "Write for us, button: Send a pitch",
    ],
    [{ blockType: "newsletterSignup", heading: " Join " }, "Join"],
    [{ blockType: "contributors", title: "Editors", people: [1] }, "Editors, 1 person"],
    [{ blockType: "contributors", people: [1, 2] }, "2 people"],
    [{ blockType: "collectionGrid", slots: [{}, {}] }, "2 slots"],
    [{ blockType: "timeline", title: "The week", events: [{}, {}] }, "The week, 2 events"],
    [{ blockType: "volumeView", populateBy: "collection", limit: 6 }, "Latest 6 volumes"],
    [{ blockType: "volumeView", populateBy: "collection" }, "Latest volumes"],
    [
      { blockType: "volumeView", populateBy: "selection", selectedDocs: [1] },
      "1 volume picked by hand",
    ],
    [{ blockType: "topicsList" }, ""],
    [undefined, ""],
  ])("summarizes %j", (block, summary) => {
    expect(summarizeBlock(block)).toBe(summary)
  })
})

it("finds the document a Media or Form block shows", () => {
  expect(docInBlock({ blockType: "mediaBlock", media: 3 })).toEqual({ relationTo: "media", id: 3 })
  expect(docInBlock({ blockType: "formBlock", form: 5 })).toEqual({ relationTo: "forms", id: 5 })
  expect(docInBlock({ blockType: "mediaBlock" })).toBeUndefined()
  expect(docInBlock({ blockType: "cta" })).toBeUndefined()
  expect(docInBlock(undefined)).toBeUndefined()
})
