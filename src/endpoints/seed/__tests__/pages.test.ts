import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"

import { createPages, seedLocalPage } from "../pages"

vi.mock("../forms", () => ({ createContactForm: async () => ({ id: 9 }) }))

const mockCreate = vi.fn()
const mockUpdate = vi.fn()
const mockFind = vi.fn()

const mockPayload = {
  create: mockCreate,
  update: mockUpdate,
  find: mockFind,
  logger: { warn: vi.fn() },
} as never

const pageData = { title: "About", slug: "about" } as never
const context = { disableRevalidate: true }

beforeEach(() => {
  vi.clearAllMocks()
})

describe("seedLocalPage", () => {
  it("creates the page published, with the caller's context", async () => {
    mockFind.mockResolvedValueOnce({ docs: [] })
    mockCreate.mockResolvedValueOnce({ id: 1 })

    await expect(seedLocalPage(mockPayload, pageData, context)).resolves.toEqual({ id: 1 })
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "pages",
        context,
        data: expect.objectContaining({ slug: "about", _status: "published" }),
      }),
    )
  })

  it("replaces a page already at the slug, keeping the context", async () => {
    mockFind.mockResolvedValueOnce({ docs: [{ id: 4 }] })
    mockUpdate.mockResolvedValueOnce({ id: 4 })

    await expect(seedLocalPage(mockPayload, pageData, context)).resolves.toEqual({ id: 4 })
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "pages", id: 4, context }),
    )
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("passes on a failure", async () => {
    const failure = new Error("connection refused")
    mockFind.mockResolvedValueOnce({ docs: [] })
    mockCreate.mockRejectedValueOnce(failure)

    await expect(seedLocalPage(mockPayload, pageData, context)).rejects.toBe(failure)
  })
})

describe("createPages", () => {
  it("lays out /feeds with a Feed list for the RSS feeds and one for the sitemaps", async () => {
    mockFind.mockResolvedValue({ docs: [] })
    mockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))

    const { feedsPage } = await createPages(mockPayload, undefined, undefined, context)

    expect(feedsPage.slug).toBe("feeds")
    expect(feedsPage.layout.map((block) => block.blockType === "feedsList" && block.list)).toEqual([
      "feeds",
      "sitemaps",
    ])
  })

  it("seeds the Articles page with the panels articles end with on a site without one", async () => {
    mockFind.mockResolvedValue({ docs: [] })
    mockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))

    const { articlesPage } = await createPages(mockPayload, undefined, undefined, context)

    expect(articlesPage.key).toBe("articles")
    expect(articlesPage.template?.aside).toEqual(DEFAULT_ASIDES.article)
  })
})
