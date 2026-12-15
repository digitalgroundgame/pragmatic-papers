// @vitest-environment node
import type { Article } from "@/payload-types"
import { afterEach, describe, expect, it, vi } from "vitest"
import { draftsCollection, readersRow } from "@/utilities/__tests__/readersCopyHelpers"

vi.mock("@/plugins/notifications/inbox", () => ({
  notify: vi.fn().mockResolvedValue(1),
  updateNotices: vi.fn().mockResolvedValue(undefined),
  clearNotices: vi.fn().mockResolvedValue(undefined),
}))

const { clearNotices, notify, updateNotices } = await import("@/plugins/notifications/inbox")
const { ARTICLE_PUBLISHED_TYPE, clearPublishNotices, notifyAuthorsOnPublish } =
  await import("../notifyAuthorsOnPublish")

const payload = { logger: { error: vi.fn() }, findByID: readersRow() }
const req = (context: Record<string, unknown> = {}) => ({ payload, context }) as never

const article = (status: Article["_status"], extra: Partial<Article> = {}): Article =>
  ({
    id: 5,
    slug: "big-news",
    title: "Big news",
    _status: status,
    authors: [3, { id: 4 }],
    publishedAt: "2026-12-15T12:00:00.000Z",
    ...extra,
  }) as Article

const run = (doc: Article, previousDoc: Article, context?: Record<string, unknown>) =>
  notifyAuthorsOnPublish({
    collection: draftsCollection("articles"),
    doc,
    previousDoc,
    req: req(context),
  } as never)

afterEach(() => {
  vi.clearAllMocks()
})

describe("notifyAuthorsOnPublish", () => {
  it("tells every author once the article goes live", async () => {
    const doc = article("published")
    await expect(run(doc, article("draft"))).resolves.toBe(doc)

    expect(notify).toHaveBeenCalledWith({ payload, req: expect.anything() }, [3, 4], {
      type: ARTICLE_PUBLISHED_TYPE.slug,
      key: "5",
      title: "Your article “Big news” is live",
      href: "/articles/big-news",
      date: "2026-12-15T12:00:00.000Z",
    })
  })

  it("dates the notice now when the article has no publish date", async () => {
    await run(article("published", { publishedAt: null }), article("draft"))
    const [, , notice] = vi.mocked(notify).mock.calls[0]!
    expect(Number.isNaN(Date.parse(notice.date))).toBe(false)
  })

  it("stays quiet for seeds and imports", async () => {
    await run(article("published"), article("draft"), { disableRevalidate: true })
    expect(notify).not.toHaveBeenCalled()
  })

  it("stays quiet when an already live article is saved again", async () => {
    payload.findByID.mockImplementationOnce(async ({ id }) => ({ id, _status: "published" }))
    await run(article("published"), article("published"))
    expect(notify).not.toHaveBeenCalled()
    expect(updateNotices).not.toHaveBeenCalled()
  })

  it("moves the notices' link when a live article's slug changes", async () => {
    payload.findByID.mockImplementationOnce(async ({ id }) => ({
      id,
      slug: "old-news",
      _status: "published",
    }))
    await run(article("published"), article("published", { slug: "old-news" }))
    expect(notify).not.toHaveBeenCalled()
    expect(updateNotices).toHaveBeenCalledWith(
      { payload, req: expect.anything() },
      { type: ARTICLE_PUBLISHED_TYPE.slug, key: "5" },
      { href: "/articles/big-news" },
    )
  })

  it("stays quiet for a draft save", async () => {
    await run(article("draft"), article("draft"))
    expect(notify).not.toHaveBeenCalled()
  })

  it("stays quiet when there are no authors or no slug", async () => {
    await run(article("published", { authors: [] }), article("draft"))
    await run(article("published", { slug: undefined }), article("draft"))
    expect(notify).not.toHaveBeenCalled()
  })

  it("logs a failed notice instead of failing the publish", async () => {
    vi.mocked(notify).mockRejectedValueOnce(new Error("db down"))
    const doc = article("published")
    await expect(run(doc, article("draft"))).resolves.toBe(doc)
    expect(payload.logger.error).toHaveBeenCalledWith(
      { err: expect.any(Error) },
      "Couldn't update the bell for article 5",
    )
  })
})

describe("clearPublishNotices", () => {
  it("removes a deleted article's notices", async () => {
    const doc = article("published")
    await expect(clearPublishNotices({ doc, req: req() } as never)).resolves.toBe(doc)
    expect(clearNotices).toHaveBeenCalledWith(
      { payload, req: expect.anything() },
      { type: ARTICLE_PUBLISHED_TYPE.slug, key: "5" },
    )
  })
})
