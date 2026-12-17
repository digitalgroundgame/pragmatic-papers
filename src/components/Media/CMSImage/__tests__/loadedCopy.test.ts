import { afterEach, describe, expect, it, vi } from "vitest"

import { loadedCopy } from "../loadedCopy"

const original = "https://bucket.supabase.co/b/mug.webp?2026-08-01"
const copyURL = (src: string, w: number): string =>
  `https://pragmaticpapers.com/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=80`

function loaded(...names: string[]): void {
  vi.stubGlobal("performance", {
    getEntriesByType: () => names.map((name) => ({ name })),
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("loadedCopy", () => {
  it("returns the widest copy of the picture the optimizer sent", () => {
    loaded(copyURL(original, 640), copyURL(original, 1080), copyURL(original, 828))

    expect(loadedCopy(original)).toBe(
      `/_next/image?url=${encodeURIComponent(original)}&w=1080&q=80`,
    )
  })

  it("ignores other pictures, other files and names that aren't URLs", () => {
    loaded(
      copyURL("https://bucket.supabase.co/b/other.webp", 640),
      "https://pragmaticpapers.com/_next/static/chunks/app.js",
      "not a url",
      `https://pragmaticpapers.com/_next/image?url=${encodeURIComponent(original)}`,
    )

    expect(loadedCopy(original)).toBeNull()
  })

  it("sees copies loaded since it last looked", () => {
    loaded(copyURL(original, 640))
    expect(loadedCopy(original)).toContain("w=640")

    loaded(copyURL(original, 640), copyURL(original, 2048))
    expect(loadedCopy(original)).toContain("w=2048")
  })

  it("finds local uploads by their relative path", () => {
    loaded(copyURL("/api/media/file/mug.webp", 750))

    expect(loadedCopy("/api/media/file/mug.webp")).toContain("w=750")
  })

  it("returns nothing without resource timings", () => {
    vi.stubGlobal("performance", undefined)

    expect(loadedCopy(original)).toBeNull()
  })
})
