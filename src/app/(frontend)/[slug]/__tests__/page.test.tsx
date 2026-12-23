import { cleanup, render, screen } from "@testing-library/react"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { queryPageBySlug, jsonLd, renderBlocks, notFound, permanentRedirect } = vi.hoisted(() => ({
  queryPageBySlug: vi.fn(),
  jsonLd: vi.fn(),
  renderBlocks: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
  permanentRedirect: vi.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`)
  }),
}))

vi.mock("next/navigation", () => ({ notFound, permanentRedirect }))
vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock("@payload-config", () => ({ default: {} }))
vi.mock("payload", () => ({ getPayload: async () => ({ find: vi.fn() }) }))
vi.mock("@/data/queries", () => ({ queryPageBySlug }))
vi.mock("@/data/globals", () => ({ getGlobal: async () => ({ socials: [] }) }))
vi.mock("@/utilities/generateMeta", () => ({ generateMeta: vi.fn() }))
vi.mock("@/endpoints/seed/home-static", () => ({ homeStatic: null }))
// Children with their own tests render as markers: these tests are about the trail.
vi.mock("@/heros/RenderHero", () => ({ RenderHero: () => null }))
vi.mock("@/blocks/RenderBlocks", () => ({
  RenderBlocks: ({ blocks, ...props }: { blocks: unknown }) => {
    renderBlocks(blocks, props)
    return null
  },
}))
vi.mock("@/components/PayloadRedirects", () => ({ PayloadRedirects: () => null }))
vi.mock("@/components/LivePreviewListener", () => ({ LivePreviewListener: () => null }))
vi.mock("@/components/JsonLd", () => ({
  JsonLd: ({ data }: { data: unknown }) => {
    jsonLd(data)
    return null
  },
}))

import Page from "../page"
import HomePage from "../../page"

const renderPage = async (slug: string, page?: string) =>
  render((await Page({ params: Promise.resolve({ slug, page }) })) as React.ReactElement)

interface Crumbs {
  itemListElement: { name: string; item: string }[]
}

beforeEach(() => {
  vi.clearAllMocks()
  queryPageBySlug.mockResolvedValue({
    slug: "about",
    title: "About the Papers",
    meta: { title: "About | Pragmatic Papers" },
    hero: { type: "none" },
    layout: [],
  })
})
afterEach(cleanup)

describe("CMS page trail", () => {
  it("names the page by its title, not its slug", async () => {
    await renderPage("about")
    const nav = screen.getByRole("navigation", { name: "breadcrumb" })
    expect(nav).toHaveClass("max-w-3xl")
    expect(nav).toHaveTextContent("About the Papers")
  })

  it("gives search engines the same trail readers see", async () => {
    await renderPage("about")
    const [crumbs] = jsonLd.mock.calls[0]![0] as Crumbs[]
    expect(crumbs!.itemListElement.map(({ name }) => name)).toEqual(["Home", "About the Papers"])
    expect(crumbs!.itemListElement[1]!.item).toMatch(/\/about$/)
  })
})

describe("/feeds", () => {
  it("has nothing to show until an editor publishes a page slugged feeds", async () => {
    queryPageBySlug.mockResolvedValue(null)
    await renderPage("feeds")
    expect(renderBlocks).not.toHaveBeenCalled()
    expect(screen.queryByRole("navigation", { name: "breadcrumb" })).not.toBeInTheDocument()
  })

  it("titles the home page with the site's name, hidden", async () => {
    render((await HomePage()) as React.ReactElement)
    const h1 = screen.getByRole("heading", { level: 1 })
    expect(h1).toHaveTextContent("Pragmatic Papers")
    expect(h1).toHaveClass("sr-only")
  })

  it("renders the layout of a page slugged feeds", async () => {
    const layout = [{ blockType: "content", columns: [] }]
    queryPageBySlug.mockResolvedValue({
      slug: "feeds",
      title: "Our feeds",
      hero: { type: "none" },
      layout,
    })
    await renderPage("feeds")
    expect(queryPageBySlug).toHaveBeenCalledWith("feeds")
    expect(renderBlocks).toHaveBeenCalledWith(layout, expect.anything())
    expect(screen.getByRole("navigation", { name: "breadcrumb" })).toHaveTextContent("Our feeds")
  })
})

describe("the home page", () => {
  const layout = [{ blockType: "volumeView", populateBy: "collection" }]

  beforeEach(() => {
    queryPageBySlug.mockResolvedValue({
      slug: "home",
      title: "Home",
      hero: { type: "none" },
      layout,
    })
  })

  it("renders the page slugged home with no route for later pages, so its lists aren't paginated", async () => {
    render((await HomePage()) as React.ReactElement)
    expect(queryPageBySlug).toHaveBeenCalledWith("home")
    expect(renderBlocks).toHaveBeenCalledWith(layout, {})
    expect(jsonLd).toHaveBeenCalledOnce()
    expect(screen.queryByRole("navigation", { name: "breadcrumb" })).not.toBeInTheDocument()
  })
})

describe("a page with a list", () => {
  const layout = [{ blockType: "volumeView", populateBy: "collection" }]

  beforeEach(() => {
    queryPageBySlug.mockResolvedValue({
      slug: "volumes",
      title: "Volumes",
      hero: { type: "none" },
      layout,
    })
  })

  it("shows the first page at its own path, linking later pages under it", async () => {
    await renderPage("volumes")
    expect(renderBlocks).toHaveBeenCalledWith(layout, { pageNumber: 1, basePath: "/volumes" })
  })

  it("shows a later page at /page/<n>", async () => {
    await renderPage("volumes", "2")
    expect(renderBlocks).toHaveBeenCalledWith(layout, { pageNumber: 2, basePath: "/volumes" })
  })

  it("sends /page/1 to the page itself, which is its first page", async () => {
    await expect(renderPage("volumes", "1")).rejects.toThrow("NEXT_REDIRECT /volumes")
    expect(permanentRedirect).toHaveBeenCalledWith("/volumes")
  })

  it.each(["0", "02", "two"])("has no page %j", async (page) => {
    await expect(renderPage("volumes", page)).rejects.toThrow("NEXT_NOT_FOUND")
    expect(queryPageBySlug).not.toHaveBeenCalled()
  })

  it("sends a later page of a page with no list back to it", async () => {
    queryPageBySlug.mockResolvedValue({
      slug: "about",
      title: "About",
      hero: { type: "none" },
      layout: [{ blockType: "content", columns: [] }],
    })
    await expect(renderPage("about", "2")).rejects.toThrow("NEXT_REDIRECT /about")
    expect(renderBlocks).not.toHaveBeenCalled()
  })
})
