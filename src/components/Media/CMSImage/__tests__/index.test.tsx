import { cleanup, fireEvent, render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Media as MediaType } from "@/payload-types"

import { CMSImage } from ".."

type ImageMediaDoc = MediaType & { mimeType: `image/${string}` }

function makeMedia(overrides: Partial<MediaType> = {}): ImageMediaDoc {
  return {
    id: 1,
    alt: "A mug",
    mimeType: "image/png",
    url: "/mug.png",
    width: 800,
    height: 600,
    updatedAt: "2026-08-01T00:00:00.000Z",
    createdAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  } as ImageMediaDoc
}

afterEach(cleanup)

describe("CMSImage placeholder", () => {
  it("blurs over a preview derived from the image itself", () => {
    const { container } = render(
      <CMSImage media={makeMedia({ blurDataURL: "data:image/png;base64,AAAA" })} />,
    )

    const img = container.querySelector("img")!
    expect(img.style.backgroundImage).toContain("data:image/png;base64,AAAA")
  })

  it("shows no placeholder at all when the image has no preview of its own", () => {
    // A remote image shaped into a Media — the Merch block's case — never had
    // bytes to derive a preview from. A stand-in blob would be a fixed colour
    // over a transparent PNG: wrong in one theme, and visible through the
    // product. Better to let the container's themed background show.
    const { container } = render(<CMSImage media={makeMedia({ blurDataURL: null })} />)

    const img = container.querySelector("img")!
    expect(img.style.backgroundImage).toBe("")
  })
})

describe("CMSImage alt text", () => {
  it("renders an image uploaded before alt text was required, as decorative", () => {
    const { container } = render(<CMSImage media={makeMedia({ alt: null })} />)

    expect(container.querySelector("img")).toHaveAttribute("alt", "")
  })
})

describe("CMSImage source", () => {
  const sized = makeMedia({
    url: "https://bucket.supabase.co/storage/v1/object/public/b/mug.webp",
    width: 3000,
    height: 2000,
    focalX: 30,
    focalY: 70,
    sizes: {
      thumbnail: {
        url: "https://bucket.supabase.co/storage/v1/object/public/b/mug-300x200.webp",
        width: 300,
        height: 200,
      },
      square: {
        url: "https://bucket.supabase.co/storage/v1/object/public/b/mug-500x500.webp",
        width: 500,
        height: 500,
      },
      large: {
        url: "https://bucket.supabase.co/storage/v1/object/public/b/mug-1400x933.webp",
        width: 1400,
        height: 933,
      },
    },
  })

  it("resizes the original upload whatever the layout, so every page asks for the same URLs", () => {
    const { container: card } = render(<CMSImage media={sized} sizes="160px" />)
    const { container: hero } = render(<CMSImage media={sized} sizes="100vw" preload />)

    for (const img of [card.querySelector("img")!, hero.querySelector("img")!]) {
      expect(img).toHaveAttribute(
        "src",
        expect.stringContaining(encodeURIComponent("/b/mug.webp?")),
      )
      expect(img.getAttribute("srcset")).not.toMatch(/mug-\d+x\d+/)
      expect(img).toHaveAttribute("width", "3000")
      expect(img).toHaveAttribute("height", "2000")
    }
  })

  it("crops at the focal point in a frame of another shape", () => {
    const { container } = render(<CMSImage media={sized} fill sizes="64px" />)

    expect(container.querySelector("img")!.style.objectPosition).toBe("30% 70%")
  })
})

describe("CMSImage over a copy this page already loaded", () => {
  const media = makeMedia({
    url: "https://bucket.supabase.co/b/mug.webp",
    blurDataURL: "data:image/png;base64,AAAA",
    focalX: 30,
    focalY: 70,
  })
  const src = `${media.url}?${media.updatedAt}`
  const card = `/_next/image?url=${encodeURIComponent(src)}&w=640&q=80`

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("shows the loaded copy instead of the blur until the image loads", async () => {
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([
      { name: `https://pragmaticpapers.com${card}` } as PerformanceEntry,
    ])
    const { container } = render(<CMSImage media={media} sizes="100vw" />)
    const img = container.querySelector("img")!

    expect(img.style.backgroundImage).toBe(`url("${card}")`)
    expect(img.style.backgroundPosition).toBe("30% 70%")
    expect(img.style.backgroundImage).not.toContain("base64")

    fireEvent.load(img)
    await waitFor(() => expect(img.style.backgroundImage).toBe(""))
  })

  it("keeps the blur when the page hasn't loaded the picture", () => {
    vi.spyOn(performance, "getEntriesByType").mockReturnValue([])
    const { container } = render(<CMSImage media={media} sizes="100vw" />)

    expect(container.querySelector("img")!.style.backgroundImage).toContain(
      "data:image/png;base64,AAAA",
    )
  })
})
