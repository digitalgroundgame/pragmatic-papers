import type { Metadata } from "next"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { authors, topics } from "@/stories/fixtures/docs"

const { queries, find } = vi.hoisted(() => ({
  find: vi.fn(),
  queries: {
    queryPageBySlug: vi.fn(),
    queryUserBySlug: vi.fn(),
    queryTopicBySlug: vi.fn(),
    queryVolumesForArticles: vi.fn(async () => []),
    // /topics reads its site page; with none it shows its coded defaults.
    querySitePage: vi.fn(async () => null),
  },
}))

// The first test in this file pays for the page's whole import graph, which
// outlasts the default 5 s when the full suite is running beside it.
vi.setConfig({ testTimeout: 20_000 })

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock("@payload-config", () => ({ default: {} }))
vi.mock("payload", () => ({ getPayload: async () => ({ find }) }))
vi.mock("@payloadcms/db-postgres/drizzle", () => ({ sql: vi.fn() }))
vi.mock("@/data/queries", () => queries)
vi.mock("@/data/topics", () => ({
  articleCountsByTopic: async () => new Map(),
  topicCovers: async () => new Map(),
}))
vi.mock("@/data/globals", () => ({ getGlobal: async () => ({ socials: [] }) }))
vi.mock("@/endpoints/seed/home-static", () => ({ homeStatic: null }))

const SITE = "https://pragmaticpapers.com"

const author = authors[0]!
const topic = topics[0]!

/** The canonical URL a page's metadata names, and the og:url that must agree with it. */
const urls = (meta: Metadata) => ({
  canonical: meta.alternates?.canonical,
  og: (meta.openGraph as { url?: string } | undefined)?.url,
})

const both = (url: string) => ({ canonical: url, og: url })

/** A route's params: `page` is the `[page]` segment of a listing's later page. */
const listing = (n?: string) => ({ params: Promise.resolve({ page: n }) })
const page = (slug: string, n?: string) => ({ params: Promise.resolve({ slug, page: n }) })
beforeEach(() => {
  vi.stubEnv("SERVER_URL", SITE)
  find.mockResolvedValue({ docs: [], totalDocs: 0, totalPages: 2, page: 1 })
  queries.queryPageBySlug.mockResolvedValue({ slug: "about", title: "About", meta: {}, layout: [] })
  queries.queryUserBySlug.mockResolvedValue(author)
  queries.queryTopicBySlug.mockResolvedValue(topic)
})
afterEach(() => {
  vi.unstubAllEnvs()
})

// Every page of a listing is its own canonical: naming page 1 on page 2 would tell
// Google to drop the articles that are only on page 2.
describe("canonical URLs", () => {
  it("puts the home page at the site root, which has no later pages", async () => {
    const { generateMetadata } = await import("../page")
    queries.queryPageBySlug.mockResolvedValue({
      slug: "home",
      meta: {},
      layout: [{ blockType: "content" }, { blockType: "volumeView" }],
    })

    expect(urls(await generateMetadata())).toEqual(both(`${SITE}/`))
  })

  it("keeps a later page of another page's volume list", async () => {
    const { generateMetadata } = await import("../[slug]/page")
    queries.queryPageBySlug.mockResolvedValue({
      slug: "volumes",
      meta: {},
      layout: [{ blockType: "volumeView" }],
    })

    expect(urls(await generateMetadata(page("volumes")))).toEqual(both(`${SITE}/volumes`))
    expect(urls(await generateMetadata(page("volumes", "2")))).toEqual(
      both(`${SITE}/volumes/page/2`),
    )
  })

  it("ignores a page number on a page with nothing to paginate", async () => {
    const { generateMetadata } = await import("../[slug]/page")

    expect(urls(await generateMetadata(page("about", "3")))).toEqual(both(`${SITE}/about`))
  })

  it("names a topic's later pages, and drops a page number of 1", async () => {
    const { generateMetadata } = await import("../topics/[slug]/page")
    const path = `${SITE}/topics/${topic.slug}`

    expect(urls(await generateMetadata(page(topic.slug!, "1")))).toEqual(both(path))
    expect(urls(await generateMetadata(page(topic.slug!, "4")))).toEqual(both(`${path}/page/4`))
  })

  it("names an author's later pages, and ignores a page number the listing ignores", async () => {
    const { generateMetadata } = await import("../contributors/[slug]/page")
    const path = `${SITE}/contributors/${author.slug}`

    expect(urls(await generateMetadata(page(author.slug!, "abc")))).toEqual(both(path))
    expect(urls(await generateMetadata(page(author.slug!, "2")))).toEqual(both(`${path}/page/2`))
  })

  it("gives the topics index a canonical URL", async () => {
    const { generateMetadata } = await import("../topics/page")

    expect(urls(await generateMetadata(listing()))).toEqual(both(`${SITE}/topics`))
    expect(urls(await generateMetadata(listing("2")))).toEqual(both(`${SITE}/topics/page/2`))
  })

  it("gives the authors index a canonical URL", async () => {
    const { generateMetadata } = await import("../contributors/page")

    expect(urls(await generateMetadata(listing()))).toEqual(both(`${SITE}/contributors`))
    expect(urls(await generateMetadata(listing("3")))).toEqual(both(`${SITE}/contributors/page/3`))
  })
})

// Past the last page there's nothing to list, so there's no page to name as canonical.
describe("pages past the last one", () => {
  const is404 = { digest: expect.stringContaining("404") }

  it("are not found on the topics index", async () => {
    // The index's list is the Topics list block, which knows how many pages there are.
    const { TopicsListBlock } = await import("@/blocks/TopicsList/Component")

    await expect(TopicsListBlock({ pageNumber: 3 })).rejects.toMatchObject(is404)
    await expect(TopicsListBlock({ pageNumber: 2 })).resolves.toBeDefined()
  })

  it("are not found on a topic's article list", async () => {
    const { default: TopicPage } = await import("../topics/[slug]/page")

    await expect(TopicPage(page(topic.slug!, "3"))).rejects.toMatchObject(is404)
  })

  it("are not found on an author's article list", async () => {
    const { default: AuthorPage } = await import("../contributors/[slug]/page")

    await expect(AuthorPage(page(author.slug!, "3"))).rejects.toMatchObject(is404)
  })

  it("leave an empty first page alone, so a new topic shows its empty state", async () => {
    const { default: TopicPage } = await import("../topics/[slug]/page")
    find.mockResolvedValue({ docs: [], totalDocs: 0, totalPages: 0, page: 1 })

    await expect(TopicPage(page(topic.slug!))).resolves.toBeDefined()
  })
})

describe("search results", () => {
  it("keeps results pages out of the index, but lets crawlers follow their links", async () => {
    const { generateMetadata } = await import("../search/page")

    expect((await generateMetadata()).robots).toEqual({ index: false, follow: true })
  })
})
