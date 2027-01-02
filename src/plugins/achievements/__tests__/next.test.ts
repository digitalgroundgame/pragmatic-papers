import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { type AchievementsPluginConfig, type NextGoals, resolveAchievementsConfig } from ".."
import { nextEndpoint } from "../endpoints/mine"
import { READS_SLUG } from "../reading/constants"

import { fakePayload } from "./fakePayload"

const discussedArticle = vi.fn()
const rewardsOf = vi.fn()
const currentUser = vi.fn()
const options: AchievementsPluginConfig = {
  enabled: async () => true,
  currentUser,
  isMember: () => true,
  moderators: () => true,
  admins: () => true,
  discussedArticle,
  rewardsOf,
  reading: {
    groups: { slug: "volumes", field: "articles", numberField: "volumeNumber" },
    topics: { slug: "topics", field: "topics", nameField: "name" },
    narrationField: "narration",
  },
}

const achievements = [
  "fiveTopics",
  "firstVolume",
  "firstComment",
  "firstListen",
  "firstArticle",
].map((rule, i) => ({ id: i + 1, key: `key-${rule}`, name: rule, rule }))
const article = (id: number, topics: number[], narration: number | null = null) => ({
  id,
  _status: "published",
  title: `Article ${id}`,
  slug: `a${id}`,
  topics,
  narration,
})
const volume = (id: number, articles: number[]) => ({
  id,
  _status: "published",
  title: `Volume ${id}`,
  slug: String(id),
  volumeNumber: id,
  articles,
})

/** The newest article and volume first, as the site's sorts give them. */
function site({ reads = [] as number[], rows = [] as { id: number; achievement: number }[] } = {}) {
  const fake = fakePayload({
    achievements,
    rows: rows.map((row) => ({ ...row, user: 1 })),
  })
  fake.store.articles = [
    article(14, [1]),
    article(13, [1, 2], 90),
    article(12, [3]),
    article(11, [1]),
    article(10, [1]),
  ]
  fake.store.volumes = [volume(3, [14, 13]), volume(2, [12, 11, 10])]
  fake.store.topics = [1, 2, 3].map((id) => ({ id, name: `Topic ${id}` }))
  fake.store[READS_SLUG] = reads.map((id) => ({
    id,
    user: 1,
    article: id,
    readAt: `2026-12-${id}`,
  }))
  return fake
}

async function goals(fake: ReturnType<typeof site>, more: Partial<AchievementsPluginConfig> = {}) {
  const { handler } = nextEndpoint(resolveAchievementsConfig({ ...options, ...more }))
  const response = await handler({ payload: fake.payload } as unknown as PayloadRequest)
  expect(response.headers.get("Cache-Control")).toBe("private, no-store")
  return ((await response.json()) as NextGoals).goals
}

const brief = (all: NextGoals["goals"]) => all.map((goal) => [goal.rule, goal.article.title])

beforeEach(() => {
  currentUser.mockResolvedValue({ id: 1 })
  discussedArticle.mockResolvedValue(11)
  rewardsOf.mockResolvedValue(new Map())
})

describe("GET /api/achievements/next", () => {
  it("starts a new reader with an article, a listen and a comment", async () => {
    const shown = await goals(site())
    expect(brief(shown)).toEqual([
      ["firstArticle", "Article 14"],
      ["firstListen", "Article 13"],
      ["firstComment", "Article 11"],
    ])
    expect(shown[0]).toMatchObject({
      key: "5",
      starter: "key-firstArticle",
      how: "Read or listen to one article.",
      article: { href: "/articles/a14" },
      progress: null,
      gives: null,
    })
  })

  it("puts what they're closest to first, with the next article for it", async () => {
    const held = [{ id: 1, achievement: 5 }]
    rewardsOf.mockResolvedValue(new Map([["2", { name: "Stamp", image: "/stamp.webp" }]]))
    const shown = await goals(site({ reads: [14, 11, 10], rows: held }))
    expect(brief(shown)).toEqual([
      ["firstVolume", "Article 12"],
      ["fiveTopics", "Article 13"],
      ["firstListen", "Article 13"],
    ])
    expect(shown[0]).toMatchObject({
      volume: { title: "Volume 2", href: "/volumes/2", number: 2 },
      progress: { done: 2, total: 3 },
      gives: { name: "Stamp", image: "/stamp.webp" },
    })
    expect(shown[1]).toMatchObject({ topic: "Topic 2", progress: { done: 1, total: 5 } })
  })

  it("leaves out what they hold, what a moderator took, and what there's nothing to open for", async () => {
    const rows = [1, 3, 5].map((achievement) => ({ id: achievement, achievement }))
    const fake = site({ rows })
    fake.store[READS_SLUG] = []
    fake.store.articles = fake.store.articles!.map((doc) => ({ ...doc, narration: null }))
    const shown = await goals(fake)
    expect(brief(shown)).toEqual([["firstVolume", "Article 14"]])
    expect(shown[0]!.progress).toEqual({ done: 0, total: 2 })

    discussedArticle.mockResolvedValue(null)
    expect(brief(await goals(site(), { reading: {} }))).toEqual([["firstArticle", "Article 14"]])
  })

  it("awards what an edit completed since, rather than offering it", async () => {
    const fake = site({ reads: [14, 12], rows: [{ id: 1, achievement: 5 }] })
    fake.store.articles = fake.store.articles!.map((doc) =>
      doc.id === 14 ? { ...doc, topics: [1, 2, 4, 5] } : doc,
    )
    fake.store.volumes = [volume(3, [14])]
    expect(brief(await goals(fake))).toEqual([
      ["firstListen", "Article 13"],
      ["firstComment", "Article 11"],
    ])
    expect(fake.store.awards!.map(({ achievement }) => achievement)).toEqual([5, 1, 2])
  })

  it("makes up an award for a first comment that was missed, dated by the comment", async () => {
    const fake = site()
    const commentedAt = "2026-12-01T00:00:00.000Z"
    fake.store.users = [{ id: 1, commentedAt }]
    currentUser.mockResolvedValue({ id: 1, commentedAt })
    const shown = await goals(fake, { firstCommentField: "commentedAt" })
    expect(shown.map(({ rule }) => rule)).not.toContain("firstComment")
    expect(fake.store.awards).toEqual([
      expect.objectContaining({ achievement: 3, earnedAt: commentedAt }),
    ])
  })

  it("doesn't offer a volume that has an article nobody can read", async () => {
    const fake = site({ reads: [14], rows: [{ id: 1, achievement: 5 }] })
    fake.store.articles = [...fake.store.articles!, { ...article(9, []), _status: "draft" }]
    fake.store.volumes = [volume(3, [14, 13, 9]), volume(2, [12, 11, 10])]
    const rules = (await goals(fake)).map(({ rule }) => rule)
    expect(rules).not.toContain("firstVolume")
  })

  it("has none for someone who holds them all", async () => {
    const rows = achievements.map(({ id }) => ({ id, achievement: id }))
    expect(await goals(site({ rows }))).toEqual([])
  })

  it("is only for someone signed in", async () => {
    currentUser.mockResolvedValue(null)
    const { handler } = nextEndpoint(resolveAchievementsConfig(options))
    const response = await handler({ payload: site().payload } as unknown as PayloadRequest)
    expect(response.status).toBe(401)
  })
})
