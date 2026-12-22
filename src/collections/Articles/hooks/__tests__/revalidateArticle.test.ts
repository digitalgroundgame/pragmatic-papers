import type { Article } from "@/payload-types"
import { afterEach, describe, expect, it, vi } from "vitest"
import { draftsCollection, readersRow } from "@/utilities/__tests__/readersCopyHelpers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

const { revalidatePath, revalidateTag } = await import("next/cache")
const { purgeEdgeCache } = await import("@/hooks/purgeEdgeCache")
const { LISTING_ROUTES } = await import("@/hooks/revalidateForReaders")
const { revalidateArticle, revalidateDelete } = await import("../revalidateArticle")

const payload = {
  logger: { info: vi.fn() },
  find: vi.fn().mockResolvedValue({ docs: [{ slug: "volume-1" }] }),
  findByID: readersRow(),
}

const doc = (slug: string, status: Article["_status"]) =>
  ({ id: 1, slug, _status: status }) as Article
const req = (context: Record<string, unknown> = {}) => ({ payload, context }) as never
const paths = () => vi.mocked(revalidatePath).mock.calls.map(([path]) => path)

afterEach(() => {
  vi.clearAllMocks()
})

describe("revalidateArticle", () => {
  it("refreshes the article, its feeds and the volumes that list it when published", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("new-piece", "published"),
      previousDoc: doc("new-piece", "draft"),
      req: req(),
    } as never)

    const named = [
      "/articles/new-piece",
      "/articles/feed.xml",
      "/articles/substack.xml",
      "/articles/new-piece/substack.xml",
      "/volumes/volume-1",
      "/",
    ]
    // The listings it shows on are prerendered: every page of each is revalidated too.
    expect(paths()).toEqual([...named, ...LISTING_ROUTES])
    expect(revalidateTag).toHaveBeenCalledWith("articles-sitemap", "max")
    expect(purgeEdgeCache).toHaveBeenCalledWith(payload.logger, "article new-piece", {
      paths: named,
      shared: true,
      revalidated: { paths: paths(), tags: ["articles-sitemap"] },
    })
  })

  it("refreshes the old paths when a published article is unpublished", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("pulled", "draft"),
      previousDoc: doc("pulled", "published"),
      req: req(),
    } as never)

    expect(paths()).toContain("/articles/substack.xml")
    expect(paths()).toContain("/articles/pulled/substack.xml")
  })

  it("also refreshes the old slug's paths when a published article is renamed", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("new-slug", "published"),
      previousDoc: doc("old-slug", "published"),
      req: req(),
    } as never)

    expect(paths()).toEqual(
      expect.arrayContaining([
        "/articles/new-slug",
        "/articles/new-slug/substack.xml",
        "/articles/old-slug",
        "/articles/old-slug/substack.xml",
      ]),
    )
  })

  it("refreshes a republished article's paths once when its slug is unchanged", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("same", "published"),
      previousDoc: doc("same", "published"),
      req: req(),
    } as never)

    expect(paths().filter((path) => path === "/articles/same/substack.xml")).toHaveLength(1)
  })

  it("leaves the listings alone when an editor autosaves a published article", async () => {
    payload.findByID.mockResolvedValueOnce(doc("live", "published"))
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("live", "draft"),
      previousDoc: doc("live", "published"),
      req: req(),
    } as never)

    expect(revalidatePath).not.toHaveBeenCalled()
    expect(purgeEdgeCache).not.toHaveBeenCalled()
  })

  it("does nothing for a draft that was never published", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("draft", "draft"),
      previousDoc: doc("draft", "draft"),
      req: req(),
    } as never)

    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("does nothing when revalidation is disabled", async () => {
    await revalidateArticle({
      collection: draftsCollection("articles"),
      doc: doc("seeded", "published"),
      previousDoc: doc("seeded", "draft"),
      req: req({ disableRevalidate: true }),
    } as never)

    expect(revalidatePath).not.toHaveBeenCalled()
    expect(purgeEdgeCache).not.toHaveBeenCalled()
  })
})

describe("revalidateDelete", () => {
  it("refreshes the deleted article's feed paths", async () => {
    await revalidateDelete({ doc: doc("gone", "published"), req: req() } as never)

    expect(paths()).toContain("/articles/substack.xml")
    expect(paths()).toContain("/articles/gone/substack.xml")
  })
})
