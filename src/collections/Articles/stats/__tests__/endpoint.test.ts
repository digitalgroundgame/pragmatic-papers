import type { PayloadRequest } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { PageFigures } from "@/integrations/google/analytics"

import { type ArticleStats, articleStatsEndpoints, articleStatsHandler } from "../endpoint"
import { articleFiguresCache } from "../figures"

const ga = vi.hoisted(() => ({
  configured: true,
  pageFigures: vi.fn(),
  reportsUrl: vi.fn(() => "https://analytics.example/p1"),
}))

vi.mock("@/integrations", () => ({
  googleAnalytics: { pageFigures: ga.pageFigures, reportsUrl: ga.reportsUrl },
  integrationStatus: () => ({ configured: ga.configured }),
}))

const range = (views: number) => ({ views, readers: 1, readersWhoFinished: 0, eventCount: 0 })
const figures: PageFigures = {
  allTime: range(30),
  last30Days: range(20),
  last7Days: range(10),
  referrers: [],
}

interface Setup {
  user?: { id: number; roles: string[] } | null
  id?: string
  article?: Record<string, unknown> | null
  comments?: boolean
  likes?: boolean
  rankings?: { article: number | { id: number } }[]
  narrator?: number
  views?: Record<string, unknown> | Error
}

const editor = { id: 1, roles: ["editor"] }
const writer = { id: 2, roles: ["writer"] }

const published = {
  id: 7,
  slug: "a-story",
  publishedAt: "2026-11-01T12:00:00.000Z",
  authors: [2],
  narration: null,
  _status: "published",
}

function request({
  user = editor,
  id = "7",
  article = published,
  comments = true,
  likes = true,
  rankings = [],
  narrator,
  views = { all_time: 50, last_30_days: 40, last_7_days: 12, counting_since: "2026-10-20" },
}: Setup = {}) {
  const counts: Record<string, number> = { published: 4, "auto-hidden": 2, hidden: 1 }
  const payload = {
    config: { routes: { admin: "/admin" } },
    logger: { warn: vi.fn(), error: vi.fn() },
    findByID: vi.fn(async ({ collection }: { collection: string }) =>
      collection === "media" ? { narrator } : article,
    ),
    findGlobal: vi.fn(async ({ slug }: { slug: string }) =>
      slug === "plugins" ? { switches: { comments, likes } } : { rankings },
    ),
    db: {
      drizzle: {
        execute: vi.fn(async () => {
          if (views instanceof Error) throw views
          return { rows: [views] }
        }),
      },
    },
    count: vi.fn(
      async ({
        collection,
        where,
      }: {
        collection: string
        where: { status: { equals: string } }
      }) => ({
        totalDocs: collection === "article-likes" ? 1 : (counts[where.status.equals] ?? 0),
      }),
    ),
  }
  const req = { user, payload, routeParams: { id } } as unknown as PayloadRequest
  return { req, payload }
}

const body = async (response: Response) => (await response.json()) as ArticleStats

beforeEach(() => {
  ga.configured = true
  ga.pageFigures.mockResolvedValue(figures)
})

afterEach(() => {
  articleFiguresCache.clear()
  vi.clearAllMocks()
})

// Who may see the stats, bad ids, unpublished articles, GA's errors and its hourly cache are
// covered against a real database in tests/integration/articleStats.test.ts.
describe("article stats endpoints", () => {
  it("registers GET for the figures and POST to refresh them", () => {
    expect(articleStatsEndpoints.map(({ path, method }) => [method, path])).toEqual([
      ["get", "/:id/stats"],
      ["post", "/:id/stats/refresh"],
      ["post", "/:id/view"],
    ])
  })

  it("refuses a request with nobody signed in", async () => {
    const response = await articleStatsHandler(request({ user: null }).req)
    expect(response.status).toBe(401)
  })

  it("gives an editor GA's figures, every comment count and the ranking", async () => {
    const rankings = [{ article: 3 }, { article: { id: 7 } }, { article: 9 }]
    const response = await articleStatsHandler(request({ rankings }).req)
    const stats = await body(response)

    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    expect(stats.published).toBe(true)
    expect(stats.narration).toBe(false)
    expect(stats.analytics).toEqual({
      status: "ok",
      figures,
      fetchedAt: expect.any(String),
      throttled: false,
      reportsUrl: "https://analytics.example/p1",
    })
    expect(ga.pageFigures).toHaveBeenCalledWith({
      path: "/articles/a-story",
      since: "2026-11-01",
      countEvent: "narration_play",
    })
    expect(stats.comments).toEqual({
      published: 4,
      held: 2,
      hidden: 1,
      url: expect.stringMatching(/\/articles\/a-story#comments$/),
      moderateUrl: "/admin/collections/comments?where%5Btarget%5D%5Bequals%5D=7",
    })
    expect(stats.ranking).toEqual({ position: 2, of: 3 })
    expect(stats.publishedOn).toBe("2026-11-01")
    expect(stats.views).toEqual({
      allTime: 50,
      last30Days: 40,
      last7Days: 12,
      countingSince: "2026-10-20",
    })
  })

  it("still shows the rest when our view count can't be read, and logs it", async () => {
    const { req, payload } = request({ views: new Error("connection reset") })
    const stats = await body(await articleStatsHandler(req))

    expect(stats.views).toBeNull()
    expect(stats.analytics).toMatchObject({ status: "ok" })
    expect(payload.logger.warn).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      "Reading the view count of article 7 failed",
    )
  })

  it("gives a credited writer published comments only, and no link into GA", async () => {
    const stats = await body(await articleStatsHandler(request({ user: writer }).req))

    expect(stats.analytics).toMatchObject({ status: "ok", reportsUrl: null })
    expect(stats.comments).toEqual({ published: 4, url: expect.stringContaining("#comments") })
    expect(stats.ranking).toBeNull()
  })

  it("counts the likes for a credited writer, however few, and says when they're turned off", async () => {
    const stats = await body(await articleStatsHandler(request({ user: writer }).req))
    expect(stats.likes).toEqual({ count: 1, allowed: true })

    const off = request({ article: { ...published, allowLikes: false } })
    expect((await body(await articleStatsHandler(off.req))).likes).toEqual({
      count: 1,
      allowed: false,
    })
    expect((await body(await articleStatsHandler(request({ likes: false }).req))).likes).toBeNull()
  })

  it("lets the narrator of the article's audio see it, and says it has narration", async () => {
    const user = { id: 5, roles: ["narrator"] }
    const article = { ...published, narration: 11 }
    const stats = await body(await articleStatsHandler(request({ user, article, narrator: 5 }).req))

    expect(stats.narration).toBe(true)
  })

  it("leaves comments out while the comments switch is off", async () => {
    const { req, payload } = request({ comments: false })
    const stats = await body(await articleStatsHandler(req))

    expect(stats.comments).toBeNull()
    expect(payload.count).not.toHaveBeenCalledWith(
      expect.objectContaining({ collection: "comments" }),
    )
  })

  it("counts from GA's first day when the article has no publication date", async () => {
    const { req } = request({ article: { ...published, publishedAt: null } })
    const stats = await body(await articleStatsHandler(req))
    expect(ga.pageFigures).toHaveBeenCalledWith(expect.objectContaining({ since: "2015-08-14" }))
    expect(stats.publishedOn).toBeNull()
  })

  it("still shows comments and the ranking when GA fails, and logs GA's reason as an error", async () => {
    ga.pageFigures.mockRejectedValue(new Error("3 INVALID_ARGUMENT: Field x is not valid.\nstack"))
    const { req, payload } = request()
    const stats = await body(await articleStatsHandler(req))

    expect(stats.analytics).toEqual({
      status: "error",
      reason: "3 INVALID_ARGUMENT: Field x is not valid.",
    })
    expect(stats.comments).toMatchObject({ published: 4 })
    expect(payload.logger.error).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      "Google Analytics figures for article 7 failed: 3 INVALID_ARGUMENT: Field x is not valid.",
    )
  })
})
