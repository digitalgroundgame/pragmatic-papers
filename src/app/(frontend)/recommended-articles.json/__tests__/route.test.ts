// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const { findGlobal } = vi.hoisted(() => ({ findGlobal: vi.fn() }))

vi.mock("@/data/payload", () => ({ getPayloadClient: async () => ({ findGlobal }) }))
import { GET } from "../route"

const article = (slug: string, status: "published" | "draft", extra: object = {}) => ({
  id: slug,
  slug,
  title: slug.toUpperCase(),
  _status: status,
  publishedAt: "2026-12-01T00:00:00.000Z",
  ...extra,
})

const read = async () => {
  const res = await GET(new Request("http://localhost/recommended-articles.json") as never)
  return { res, body: (await res.json()) as { candidates: Record<string, unknown>[] } }
}

beforeEach(() => vi.clearAllMocks())

describe("/recommended-articles.json", () => {
  it("lists published articles in ranking order and drops unpublished or unpopulated ones", async () => {
    findGlobal.mockResolvedValue({
      rankings: [
        { article: article("first", "published"), engagementScore: 9 },
        { article: article("withdrawn", "draft"), engagementScore: 8 },
        { article: 42, engagementScore: 7 },
        { article: null, engagementScore: 6 },
        {
          article: article("second", "published", {
            meta: { image: { id: 1, url: "/a.webp", mimeType: "image/webp" }, description: "D" },
          }),
          engagementScore: 5,
        },
      ],
    })
    const { res, body } = await read()
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(body.candidates.map((c) => c.slug)).toEqual(["first", "second"])
    expect(body.candidates[0]).toMatchObject({
      title: "FIRST",
      metaImage: null,
      metaDescription: null,
      engagementScore: 9,
    })
    expect(body.candidates[1]).toMatchObject({
      metaImage: { url: "/a.webp" },
      metaDescription: "D",
    })
  })

  it("answers an empty list before the first ranking run", async () => {
    findGlobal.mockResolvedValue({})
    const { body } = await read()
    expect(body.candidates).toEqual([])
  })
})
