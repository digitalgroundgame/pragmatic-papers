// @vitest-environment node
import { describe, expect, it } from "vitest"

import { volumeFixture } from "@/stories/fixtures/docs"
import { landscapeImage, portraitImage } from "@/stories/fixtures/media"

import { withCoverAsShareImage } from "../shareImage"

describe("withCoverAsShareImage", () => {
  it("uses the cover when the SEO tab has no image", () => {
    const volume = volumeFixture({ cover: portraitImage, meta: { title: "Kept" } })
    expect(withCoverAsShareImage(volume).meta).toEqual({ title: "Kept", image: portraitImage })
  })

  it("keeps an SEO image an editor chose", () => {
    const volume = volumeFixture({ cover: portraitImage, meta: { image: landscapeImage } })
    expect(withCoverAsShareImage(volume).meta?.image).toBe(landscapeImage)
  })

  it("leaves a volume with no cover as it was", () => {
    const volume = volumeFixture({ cover: null, meta: {} })
    expect(withCoverAsShareImage(volume)).toBe(volume)
  })
})
