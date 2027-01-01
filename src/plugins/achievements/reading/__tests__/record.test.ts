import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { READS_SLUG } from "../constants"
import type { ReadDetails, ResolvedReadingConfig } from "../types"
import { recordRead, recordVisit } from "../record"
import { readingTotals } from "../totals"
import { fakePayload } from "./fakePayload"

const config: ResolvedReadingConfig = {
  usersSlug: "users",
  articlesSlug: "articles",
  groups: { slug: "volumes", field: "articles" },
  currentUser: async () => null,
  readers: () => false,
  disabled: false,
  enabled: async () => true,
  onRead: () => Promise.resolve(),
}

const details = (more: Partial<ReadDetails> = {}): ReadDetails => ({
  day: "2026-11-08",
  hour: 23,
  finished: false,
  listened: false,
  ...more,
})

const published = (id: number) => ({ id, _status: "published" })

let fake: ReturnType<typeof fakePayload>
beforeEach(() => {
  fake = fakePayload({
    users: [{ id: 1 }],
    articles: [published(10), published(11), published(12), { id: 13, _status: "draft" }],
    volumes: [
      { id: 1, _status: "published", articles: [10, 11] },
      { id: 2, _status: "published", articles: [10, 12] },
      { id: 3, _status: "published", articles: [] },
      { id: 4, _status: "draft", articles: [10] },
    ],
  })
})

afterEach(() => void vi.useRealTimers())

const reader = () => fake.store.users![0]!

describe("recordVisit", () => {
  it("counts the first visit of a day, and only that one", async () => {
    expect(await recordVisit(fake.payload, reader(), "2026-11-08", config)).toBe(true)
    expect(await recordVisit(fake.payload, reader(), "2026-11-08", config)).toBe(false)
    expect(await recordVisit(fake.payload, reader(), "2026-11-09", config)).toBe(true)

    expect(fake.payload.db.updateOne).toHaveBeenCalledTimes(2)
    expect(reader().reading).toEqual({
      daysVisited: 2,
      lastVisitOn: "2026-11-09",
      currentStreak: 2,
      longestStreak: 2,
    })
  })

  it("writes past the users collection's hooks", async () => {
    await recordVisit(fake.payload, reader(), "2026-11-08", config)
    expect(fake.payload.db.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", id: 1, returning: false }),
    )
  })
})

describe("recordRead", () => {
  it("keeps one row per reader and article", async () => {
    expect(await recordRead(fake.payload, reader(), 10, details(), config)).toBe(true)
    expect(await recordRead(fake.payload, reader(), 10, details(), config)).toBe(false)
    expect(fake.store[READS_SLUG]).toEqual([
      expect.objectContaining({ user: 1, article: 10, readAt: expect.any(String) }),
    ])
  })

  it("ignores drafts and articles that don't exist", async () => {
    expect(await recordRead(fake.payload, reader(), 13, details(), config)).toBe(false)
    expect(await recordRead(fake.payload, reader(), 99, details(), config)).toBe(false)
    expect(fake.store[READS_SLUG]).toEqual([])
  })

  it("keeps the first read's day and hour, and when it was first finished and heard", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-11-09T07:30:00Z"), toFake: ["Date"] })
    const record = (more: Partial<ReadDetails>) =>
      recordRead(fake.payload, reader(), 10, details(more), config)
    const row = () => fake.store[READS_SLUG]![0]

    await record({})
    expect(row()).toMatchObject({
      readOn: "2026-11-08",
      readHour: 23,
      finishedAt: null,
      listenedAt: null,
    })

    const later = "2026-11-10T12:00:00.000Z"
    vi.setSystemTime(Date.parse(later))
    await record({ day: "2026-11-10", hour: 12, finished: true })
    expect(row()).toMatchObject({
      readOn: "2026-11-08",
      readHour: 23,
      finishedAt: later,
      listenedAt: null,
    })

    vi.setSystemTime(Date.parse("2026-11-11T12:00:00Z"))
    await record({ finished: true })
    expect(fake.payload.db.updateOne).toHaveBeenCalledOnce()
    await record({ listened: true })
    expect(row()).toMatchObject({ finishedAt: later, listenedAt: "2026-11-11T12:00:00.000Z" })
    expect(fake.store[READS_SLUG]).toHaveLength(1)
  })

  it("keeps both when two reports of one article arrive at once", async () => {
    fake.store[READS_SLUG]!.push({ id: 1, user: 1, article: 10 })
    fake.payload.find.mockResolvedValueOnce({ docs: [] })
    expect(await recordRead(fake.payload, reader(), 10, details({ listened: true }), config)).toBe(
      false,
    )
    expect(fake.store[READS_SLUG]).toEqual([
      expect.objectContaining({ id: 1, listenedAt: expect.any(String) }),
    ])
  })

  it("doesn't hide a read that couldn't be saved", async () => {
    fake.payload.create.mockRejectedValueOnce(new Error("database down"))
    await expect(recordRead(fake.payload, reader(), 10, details(), config)).rejects.toThrow(
      "database down",
    )
  })
})

describe("readingTotals", () => {
  const now = Date.parse("2026-11-09T18:00:00Z")

  it("counts articles, the published volumes finished, and the visits", async () => {
    await recordVisit(fake.payload, reader(), "2026-11-08", config)
    await recordVisit(fake.payload, reader(), "2026-11-09", config)
    for (const article of [10, 11])
      await recordRead(fake.payload, reader(), article, details(), config)

    expect(await readingTotals(fake.payload, reader(), config, now)).toMatchObject({
      articlesRead: 2,
      // Volume 1 only: 2 is missing an article, 3 is empty and 4 is a draft.
      volumesRead: 1,
      daysVisited: 2,
      currentStreak: 2,
      longestStreak: 2,
    })
  })

  it("has no volumes to count when the site has none", async () => {
    const withoutGroups = { ...config, groups: undefined }
    expect(await readingTotals(fake.payload, reader(), withoutGroups, now)).toMatchObject({
      articlesRead: 0,
      volumesRead: null,
      volumes: null,
      next: null,
      currentStreak: 0,
    })
  })

  describe("the reading it lists", () => {
    const article = (id: number, _status = "published") => ({
      id,
      _status,
      title: `Article ${id}`,
      slug: `article-${id}`,
      heroImage: id === 20 ? { id: 5, url: "/hero.webp" } : null,
    })
    const volume = (id: number, articles: number[]) => ({
      id,
      _status: "published",
      title: `Volume title ${id}`,
      slug: String(id),
      volumeNumber: id === 9 ? null : id,
      publishedAt: `2026-0${id}-01`,
      articles,
    })
    const numbered = {
      ...config,
      groups: { slug: "volumes", field: "articles", numberField: "volumeNumber" },
    } as const

    const listed = (reads: [article: number, readAt: string][]) => {
      const { payload } = fakePayload({
        users: [{ id: 1 }],
        articles: [...[20, 21, 22, 30, 31, 40, 50].map((id) => article(id)), article(23, "draft")],
        volumes: [
          volume(2, [20, 23, 21, 22]),
          volume(3, [30, 31]),
          volume(4, [40]),
          volume(9, [50]),
        ],
        reads: reads.map(([id, readAt], i) => ({ id: i + 1, user: 1, article: id, readAt })),
      })
      return readingTotals(payload, { id: 1 }, numbered, now)
    }

    it("puts the volume read from last first, with how far they are through it", async () => {
      const { volumes } = await listed([
        [30, "2026-11-01"],
        [31, "2026-11-02"],
        [20, "2026-11-03"],
      ])
      expect(volumes).toEqual([
        { title: "Volume title 2", href: "/volumes/2", number: 2, articles: 4, read: 1 },
        { title: "Volume title 3", href: "/volumes/3", number: 3, articles: 2, read: 2 },
      ])
    })

    it("offers someone who hasn't read any the newest volumes", async () => {
      const { volumes, next, recent } = await listed([])
      expect(volumes).toHaveLength(3)
      expect(volumes![0]).toMatchObject({ title: "Volume title 9", number: null, read: 0 })
      expect(next).toBeNull()
      expect(recent).toEqual([])
    })

    it("names the next article of the volume they're in, past drafts and finished volumes", async () => {
      const { next } = await listed([
        [20, "2026-11-01"],
        [40, "2026-11-05"],
      ])
      expect(next).toEqual({
        title: "Article 21",
        href: "/articles/article-21",
        image: null,
        volume: { title: "Volume title 2", number: 2 },
      })
      expect((await listed([[40, "2026-11-05"]])).next).toBeNull()
    })

    it("lists the last few reads, newest first, leaving out an article since unpublished", async () => {
      const { recent } = await listed([
        [21, "2026-11-01"],
        [22, "2026-11-02"],
        [30, "2026-11-03"],
        [20, "2026-11-04"],
        [23, "2026-11-05"],
      ])
      expect(recent.map(({ title }) => title)).toEqual(["Article 20", "Article 30", "Article 22"])
      expect(recent[0]).toEqual({
        title: "Article 20",
        href: "/articles/article-20",
        image: { id: 5, url: "/hero.webp" },
        readAt: "2026-11-04",
      })
    })
  })
})
