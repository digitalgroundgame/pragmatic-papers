import { describe, expect, it } from "vitest"

import { docRef, readRow, shorten } from "../readRow"

describe("readRow", () => {
  it("reads nested text, dates and select names in order, leaving out what's empty", () => {
    expect(
      readRow(
        {
          at: "2026-03-02T00:00:00.000Z",
          kind: "ready",
          link: { label: "  Roll\ncall " },
          note: " ",
        },
        [
          { path: "at", as: "date" },
          { path: "note" },
          { path: "kind", options: { ready: "Ready" } },
          { path: "link.label" },
        ],
      ),
    ).toEqual(["Mar 2, 2026", "Ready", "Roll call"])
  })

  it("takes the first path that's filled in", () => {
    const parts = [{ path: ["title", "svgAsset"], relationTo: "map-assets" }]
    expect(readRow({ title: "2026", svgAsset: 4 }, parts)).toEqual(["2026"])
    expect(readRow({ title: "", svgAsset: 4 }, parts)).toEqual([
      { relationTo: "map-assets", id: 4 },
    ])
  })

  it("shows a link's label, else where its type says it goes", () => {
    const parts = [{ path: "link", as: "link" as const }]
    const link = { url: "https://x.com", reference: { relationTo: "pages", value: 3 } }
    expect(readRow({ link: { ...link, type: "custom" } }, parts)).toEqual(["https://x.com"])
    expect(readRow({ link: { ...link, type: "reference" } }, parts)).toEqual([
      { relationTo: "pages", id: 3 },
    ])
    expect(readRow({ link: { ...link, type: "custom", label: "X" } }, parts)).toEqual(["X"])
    expect(readRow({}, parts)).toEqual([])
  })

  it("shows a number, zero included", () => {
    expect(readRow({ value: 0 }, [{ path: ["label", "value"] }])).toEqual(["0"])
  })

  it("has nothing to say about a new row", () => {
    expect(readRow(undefined, [{ path: "a.b" }, { path: "at", as: "date" }])).toEqual([])
  })
})

describe("docRef", () => {
  it("takes the collection from a relationship that names one", () => {
    expect(docRef({ relationTo: "volumes", value: 2 })).toEqual({ relationTo: "volumes", id: 2 })
    expect(docRef({ relationTo: "volumes", value: null })).toBeUndefined()
    expect(docRef(2)).toBeUndefined()
  })
})

it("shortens at a word", () => {
  expect(shorten("one two three", 9)).toBe("one two…")
  expect(shorten("one", 9)).toBe("one")
})
