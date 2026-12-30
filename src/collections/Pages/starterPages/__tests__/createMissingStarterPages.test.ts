import { beforeEach, describe, expect, it, vi } from "vitest"

import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"

import { createMissingStarterPages, seedPage, STARTER_PAGES } from ".."

const FEEDS_KEY = "seeded:pages:feeds"

const count = vi.fn()
const create = vi.fn()
const find = vi.fn()
const update = vi.fn()
const kv = { has: vi.fn(), set: vi.fn() }
const logger = { info: vi.fn(), error: vi.fn(), warn: vi.fn() }
const payload = { count, create, find, update, kv, logger } as never

const page = (slug: string) => ({ title: slug, slug, layout: [] }) as never

beforeEach(() => {
  vi.clearAllMocks()
  kv.has.mockResolvedValue(false)
  count.mockResolvedValue({ totalDocs: 0 })
  create.mockImplementation(async ({ data }) => ({ id: 1, ...data }))
  update.mockImplementation(async ({ id, data }) => ({ id, ...data }))
  find.mockResolvedValue({ docs: [] })
})

describe("createMissingStarterPages", () => {
  it("creates a page the site has never had as an unpublished draft, and remembers it", async () => {
    await expect(createMissingStarterPages(payload, [page("feeds")])).resolves.toEqual(["feeds"])
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "pages", where: { slug: { equals: "feeds" } } }),
    )
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "pages",
        draft: true,
        data: expect.objectContaining({ slug: "feeds", _status: "draft" }),
        context: { disableRevalidate: true },
      }),
    )
    expect(kv.set).toHaveBeenCalledWith(FEEDS_KEY, expect.any(Object))
  })

  it("keeps a page already at the slug, published or not, and remembers it", async () => {
    count.mockResolvedValue({ totalDocs: 1 })
    await expect(createMissingStarterPages(payload, [page("feeds")])).resolves.toEqual([])
    expect(create).not.toHaveBeenCalled()
    expect(kv.set).toHaveBeenCalledWith(FEEDS_KEY, expect.any(Object))
  })

  it("doesn't bring back a page the site has had, even once it's deleted", async () => {
    kv.has.mockResolvedValue(true)
    await expect(createMissingStarterPages(payload, [page("feeds")])).resolves.toEqual([])
    expect(count).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it("logs a page it can't create, tries again next deploy, and carries on", async () => {
    create.mockRejectedValueOnce(new Error("connection refused"))
    await expect(createMissingStarterPages(payload, [page("a"), page("b")])).resolves.toEqual(["b"])
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "a" }),
      "Creating a starter page failed",
    )
    expect(kv.set).not.toHaveBeenCalledWith("seeded:pages:a", expect.anything())
    expect(kv.set).toHaveBeenCalledWith("seeded:pages:b", expect.any(Object))
  })

  it("builds a page that depends on the site, and carries on when that fails", async () => {
    const works = async () => page("privacy-policy")
    const breaks = async () => {
      throw new Error("no database")
    }
    await expect(createMissingStarterPages(payload, [breaks, works])).resolves.toEqual([
      "privacy-policy",
    ])
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "breaks" }),
      "Creating a starter page failed",
    )
  })

  it("doesn't ship /feeds: editors write their own", () => {
    expect(STARTER_PAGES.map((p) => p.slug)).not.toContain("feeds")
  })

  it("ships /topics as the Topics site page: its key, a fixed slug, the list and the panels", () => {
    const topics = STARTER_PAGES.find((p) => p.slug === "topics")
    expect(topics).toMatchObject({ key: "topics", generateSlug: false })
    expect(topics?._status).toBeUndefined()
    expect(topics?.layout.map((block) => block.blockType)).toEqual(["topicsList"])
    expect(topics?.aside?.map((panel) => panel.source)).toEqual(["mostRead", "latestVolume"])
    // Its template: what each topic page shows, unless the topic has its own.
    expect(topics?.template?.aside?.map((panel) => panel.source)).toEqual([
      "mostRead",
      "contributors",
      "relatedTopics",
    ])
  })

  it("ships /articles as the Articles site page, its template the panels articles end with", () => {
    const articles = STARTER_PAGES.find((p) => p.slug === "articles")
    expect(articles).toMatchObject({ key: "articles", generateSlug: false })
    expect(articles?._status).toBeUndefined()
    expect(articles?.template?.aside).toEqual(DEFAULT_ASIDES.article)
  })
})

describe("seedPage, for the local seed", () => {
  const options = { status: "published", existing: "replace", context: { x: 1 } } as const

  it("creates the page published, with the caller's context, past any seeded record", async () => {
    kv.has.mockResolvedValue(true)
    const made = await seedPage(payload, page("about"), options)
    expect(made).toMatchObject({ slug: "about", _status: "published" })
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        draft: false,
        context: { x: 1 },
        data: expect.objectContaining({ publishedAt: expect.any(String) }),
      }),
    )
    expect(kv.set).not.toHaveBeenCalled()
  })

  it("replaces a page a failed cleanup left at the slug", async () => {
    find.mockResolvedValue({ docs: [{ id: 4 }] })
    await expect(seedPage(payload, page("about"), options)).resolves.toMatchObject({ id: 4 })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "pages", id: 4, context: { x: 1 } }),
    )
    expect(create).not.toHaveBeenCalled()
  })

  it("keeps a publish date the definition gives", async () => {
    const dated = { ...(page("about") as object), publishedAt: "2026-01-01T00:00:00.000Z" }
    await seedPage(payload, dated as never, options)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ publishedAt: "2026-01-01T00:00:00.000Z" }),
      }),
    )
  })
})
