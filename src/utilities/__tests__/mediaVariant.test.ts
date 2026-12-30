import { describe, expect, it } from "vitest"

import { mediaVariant, selectVariants } from "../mediaVariant"

const media = {
  sizes: {
    square: { url: "/media/mug-500x500.webp", width: 500, height: 500 },
    og: { url: null, width: null, height: null },
  },
}

describe("mediaVariant", () => {
  it("returns the stored variant", () => {
    expect(mediaVariant(media, "square")).toEqual({
      url: "/media/mug-500x500.webp",
      width: 500,
      height: 500,
    })
  })

  it("returns nothing for a variant the upload doesn't have, or no upload", () => {
    expect(mediaVariant(media, "thumbnail")).toBeUndefined()
    expect(mediaVariant({ sizes: null }, "square")).toBeUndefined()
    expect(mediaVariant(null, "square")).toBeUndefined()
    expect(mediaVariant(undefined, "og")).toBeUndefined()
  })
})

describe("selectVariants", () => {
  it("selects only the named variants", () => {
    expect(selectVariants("thumbnail")).toEqual({ sizes: { thumbnail: true } })
    expect(selectVariants("square", "og")).toEqual({ sizes: { square: true, og: true } })
  })
})
