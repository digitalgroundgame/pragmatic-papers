import { describe, expect, it } from "vitest"

import { drilldownImagePath, drilldownMeta } from "../meta"

const composed = { generatedAt: "2026-09-20T18:00:00.000Z" }

describe("drilldownImagePath", () => {
  it("changes with the data's date", () => {
    expect(drilldownImagePath("courts", composed.generatedAt)).toBe(
      "/next/interactives/courts/image?v=2026-09-20T18%3A00%3A00.000Z",
    )
    expect(drilldownImagePath("a b", "x")).toBe("/next/interactives/a%20b/image?v=x")
  })
})

describe("drilldownMeta", () => {
  const meta = { title: "Courts", openGraph: { siteName: "Site" }, twitter: { site: "@x" } }

  it("puts the card in the link previews, keeping the rest", () => {
    const out = drilldownMeta(meta, { title: "Courts", meta: {} }, "courts", composed)
    const image = expect.objectContaining({
      url: expect.stringMatching(/\/next\/interactives\/courts\/image\?v=/),
      alt: expect.stringContaining("Courts"),
      width: 1200,
      height: 630,
    })
    expect(out.title).toBe("Courts")
    expect(out.openGraph).toEqual({ siteName: "Site", images: [image] })
    expect(out.twitter).toEqual({ site: "@x", card: "summary_large_image", images: [image] })
  })

  it("leaves an editor's meta image, and a page with no data, as they are", () => {
    expect(drilldownMeta(meta, { title: "Courts", meta: { image: 7 } }, "courts", composed)).toBe(
      meta,
    )
    expect(drilldownMeta(meta, { title: "Courts", meta: {} }, "courts", null)).toBe(meta)
  })
})
