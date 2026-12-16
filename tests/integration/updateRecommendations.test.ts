import { createLocalReq, type Payload, type PayloadRequest } from "payload"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { GET as recommendedArticles } from "@/app/(frontend)/recommended-articles.json/route"
import { updateRecommendationsTask } from "@/jobs/updateRecommendations"
import { relationshipId } from "@/utilities/relationships"

import { createArticle, createVolume } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// The recommendations job against the real database, with GA4's Data API answered here.
const ga = vi.hoisted(() => ({ rows: [] as Array<[string, number, number]>, calls: 0 }))
vi.mock("@google-analytics/data", () => ({
  BetaAnalyticsDataClient: class {
    async runReport() {
      ga.calls++
      return [
        {
          rows: ga.rows.map(([path, scrolled, total]) => ({
            dimensionValues: [{ value: path }],
            metricValues: [{ value: String(scrolled) }, { value: String(total) }],
          })),
        },
      ]
    }
  },
}))

let payload: Payload
const DAY_MS = 24 * 60 * 60 * 1000

async function runJob(): Promise<number> {
  const req = (await createLocalReq({}, payload)) as PayloadRequest
  const handler = updateRecommendationsTask.handler as (args: {
    req: PayloadRequest
  }) => Promise<{ output: { count: number } }>
  return (await handler({ req })).output.count
}

async function rankedArticleIds(): Promise<number[]> {
  const global = await payload.findGlobal({ slug: "article-recommendations", depth: 0 })
  return (global.rankings ?? []).map((row) => relationshipId(row.article)!)
}

async function publishedAgo(id: number, days: number) {
  await payload.update({
    collection: "articles",
    id,
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { publishedAt: new Date(Date.now() - days * DAY_MS).toISOString() },
  })
}

beforeAll(async () => {
  payload = await getPayload()
})

afterEach(() => {
  vi.unstubAllEnvs()
  ga.rows = []
  ga.calls = 0
})

describe("updateRecommendations job", () => {
  it("seeds random rankings from published articles outside production", async () => {
    const writer = await createUser("writer")
    const articles = []
    for (let i = 0; i < 3; i++) articles.push(await createArticle({ authors: [writer.id] }))
    await createArticle({ authors: [writer.id], _status: "draft" })

    const count = await runJob()

    const ranked = await rankedArticleIds()
    expect(count).toBe(ranked.length)
    expect(ranked.sort()).toEqual(articles.map((a) => a.id).sort())
    expect(ga.calls).toBe(0)
  })

  it("keeps the stored rankings in production without Google Analytics", async () => {
    const writer = await createUser("writer")
    await createArticle({ authors: [writer.id] })
    await runJob()
    const before = await rankedArticleIds()
    expect(before.length).toBeGreaterThan(0)

    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("GA4_PROPERTY_ID", "")

    expect(await runJob()).toBe(0)
    expect(await rankedArticleIds()).toEqual(before)
    expect(ga.calls).toBe(0)
  })

  it("ranks articles by how far readers scroll, newest weighted up, in production", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("GA4_PROPERTY_ID", "123")
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "svc@example.com")
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY", "key")

    const writer = await createUser("writer")
    const created = []
    for (let i = 0; i < 5; i++) created.push(await createArticle({ authors: [writer.id] }))
    const [read, skimmed, latest, quiet, unseen] = created
    // Read widely, then unpublished: GA still has its traffic.
    const withdrawn = await createArticle({ authors: [writer.id] })
    await payload.update({
      collection: "articles",
      id: withdrawn.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { _status: "draft" },
    })
    await publishedAgo(read!.id, 7)
    await publishedAgo(skimmed!.id, 7)
    await publishedAgo(latest!.id, 1)
    await publishedAgo(quiet!.id, 1)
    // The newest volume's articles count even with few readers.
    await createVolume({ articles: [latest!.id], volumeNumber: 99_999 })

    ga.rows = [
      // Two paths for one article (a query string, a trailing slash) are added together.
      [`/articles/${read!.slug}`, 40, 50],
      [`/articles/${read!.slug}/?utm=x`, 40, 50],
      [`/articles/${skimmed!.slug}`, 10, 100],
      [`/articles/${latest!.slug}`, 3, 4],
      // Too few readers, and not in the newest volume.
      [`/articles/${quiet!.slug}`, 4, 4],
      ["/articles/", 1, 1],
      [`/articles/${withdrawn.slug}`, 90, 100],
    ]

    expect(await runJob()).toBe(3)
    // Scroll rate × recency: latest 0.75 a day old (0.73) beats read 0.8 a week old (0.69).
    expect(await rankedArticleIds()).toEqual([latest!.id, read!.id, skimmed!.id])
    expect(await rankedArticleIds()).not.toContain(unseen!.id)
  })

  it("leaves an article unpublished since the last run out of the recommendations feed", async () => {
    const writer = await createUser("writer")
    const kept = await createArticle({ authors: [writer.id] })
    const withdrawn = await createArticle({ authors: [writer.id] })
    await payload.updateGlobal({
      slug: "article-recommendations",
      data: {
        rankings: [
          { article: withdrawn.id, engagementScore: 0.9 },
          { article: kept.id, engagementScore: 0.5 },
        ],
      },
    })
    await payload.update({
      collection: "articles",
      id: withdrawn.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { _status: "draft" },
    })

    const response = await recommendedArticles(
      new Request("http://localhost/recommended-articles.json") as never,
    )
    const { candidates } = (await response.json()) as { candidates: Array<{ slug: string }> }
    expect(candidates.map((c) => c.slug)).toEqual([kept.slug])
  })
})
