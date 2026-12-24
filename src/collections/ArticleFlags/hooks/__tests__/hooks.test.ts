import type { Payload } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { ArticleFlag, User } from "@/payload-types"

vi.mock("@/plugins/notifications/inbox", () => ({
  notify: vi.fn(),
  updateNotices: vi.fn(),
  clearNotices: vi.fn(),
  inboxSource: vi.fn((source) => source),
}))

const { clearNotices, notify, updateNotices } = await import("@/plugins/notifications/inbox")
const { articleFlagNotifications } = await import("../../notifications")
const { closeFlagsOnTrash, deleteFlagsWithArticle } = await import("../articleHooks")
const { clearFlagNotices, notifyOfFlag } = await import("../notifyOfFlag")
const { trackFlagStatus } = await import("../trackFlagStatus")

const payload = {
  config: { routes: { admin: "/admin" } },
  count: vi.fn(async () => ({ totalDocs: 0 })),
  find: vi.fn(async () => ({ docs: [{ id: 2 }, { id: 3 }] })),
  findByID: vi.fn(async () => ({ title: "Big news", authors: [3], createdBy: 3 })),
  findGlobal: vi.fn(async () => ({ experiments: { articleFlags: true } })),
  update: vi.fn(),
  delete: vi.fn(),
}
const req = { payload, user: { id: 1 } }

const flag = (extra: Partial<ArticleFlag> = {}) =>
  ({ id: 9, article: 5, reasons: ["title", "hero"], status: "open", ...extra }) as ArticleFlag

const track = (args: object) => trackFlagStatus({ req, ...args } as never)
const changed = (doc: ArticleFlag, previousDoc?: ArticleFlag, request: object = req) =>
  notifyOfFlag({ doc, previousDoc, req: request } as never)

const people = {
  or: [
    { roles: { in: ["editor", "chief-editor", "admin"] } },
    { id: { in: [3] }, roles: { in: ["admin", "chief-editor", "editor", "writer", "narrator"] } },
  ],
}
const target = { type: "article-flagged", key: "9" }

afterEach(() => {
  vi.clearAllMocks()
})

describe("trackFlagStatus", () => {
  it("credits whoever raises a flag", async () => {
    expect(await track({ operation: "create", data: { article: 5 } })).toMatchObject({
      flaggedBy: 1,
      fixedBy: null,
    })
  })

  it("refuses a second open flag on an article", async () => {
    payload.count.mockResolvedValueOnce({ totalDocs: 1 })
    await expect(track({ operation: "create", data: { article: 5 } })).rejects.toMatchObject({
      status: 409,
    })
  })

  it("records who fixed it, and forgets them when it's reopened", async () => {
    expect(
      await track({ operation: "update", data: { status: "fixed" }, originalDoc: flag() }),
    ).toMatchObject({ fixedBy: 1, fixedAt: expect.any(String) })
    expect(
      await track({
        operation: "update",
        data: { status: "open" },
        originalDoc: flag({ status: "fixed" }),
      }),
    ).toMatchObject({ fixedBy: null, fixedAt: null })
  })

  it("leaves an edit that keeps the status alone", async () => {
    const data = { note: "More" }
    expect(await track({ operation: "update", data, originalDoc: flag() })).toEqual({
      note: "More",
    })
    expect(payload.count).not.toHaveBeenCalled()
  })

  it("copes with a flag made by code, with no user", async () => {
    expect(
      await trackFlagStatus({
        req: { payload },
        operation: "create",
        data: { article: 5, status: "fixed" },
      } as never),
    ).toMatchObject({ flaggedBy: null, fixedBy: null })
  })
})

describe("notifyOfFlag", () => {
  it("tells its writers and the other editors what it needs, linking to its edit page", async () => {
    await changed(flag({ note: "Dull" }))
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          and: [people, { id: { not_equals: 1 } }],
        },
      }),
    )
    const notice = {
      ...target,
      summary: "Needs hero, Fix title: Dull",
      href: "/admin/collections/articles/5",
      date: expect.any(String),
    }
    expect(notify).toHaveBeenCalledWith({ payload, req }, [3], {
      ...notice,
      title: "Your article “Big news” needs work",
    })
    expect(notify).toHaveBeenCalledWith({ payload, req }, [2], {
      ...notice,
      title: "“Big news” needs work",
    })
  })

  it("tells every editor when code raised it", async () => {
    await changed(flag(), undefined, { payload })
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [people] },
      }),
    )
  })

  it("updates the notice when the reasons change, without telling anyone again", async () => {
    await changed(flag({ reasons: ["seo"] }), flag())
    expect(updateNotices).toHaveBeenCalledWith({ payload, req }, target, { summary: "Needs SEO" })
    expect(notify).not.toHaveBeenCalled()
  })

  it("takes the notice back once, when it's fixed", async () => {
    await changed(flag({ status: "fixed" }), flag())
    await changed(flag({ status: "fixed" }), flag({ status: "fixed" }))
    expect(clearNotices).toHaveBeenCalledExactlyOnceWith({ payload, req }, target)
    expect(notify).not.toHaveBeenCalled()
  })

  it("takes the notice back when the flag is deleted", async () => {
    await clearFlagNotices({ doc: flag(), req } as never)
    expect(clearNotices).toHaveBeenCalledWith({ payload, req }, target)
  })
})

describe("article hooks", () => {
  const save = (doc: object, previousDoc: object) =>
    closeFlagsOnTrash({ doc: { id: 5, ...doc }, previousDoc, req } as never)

  it("closes open flags only on the save that trashes the article", async () => {
    await save({}, {})
    await save({ deletedAt: "2026-12-27" }, { deletedAt: "2026-12-27" })
    expect(payload.update).not.toHaveBeenCalled()
    await save({ deletedAt: "2026-12-27" }, {})
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { article: { equals: 5 }, status: { equals: "open" } },
        data: { status: "fixed" },
      }),
    )
  })

  it("deletes an article's flags with it", async () => {
    await deleteFlagsWithArticle({ id: 5, req } as never)
    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { article: { equals: 5 } } }),
    )
  })
})

describe("articleFlagNotifications", () => {
  const { enabled } = articleFlagNotifications()
  const on = (role: string) =>
    enabled!(payload as unknown as Payload, { roles: [role] } as unknown as User)

  it("is in the bell for staff only, while the experiment is on", async () => {
    expect(await on("editor")).toBe(true)
    expect(await on("writer")).toBe(true)
    expect(await on("member")).toBe(false)
    payload.findGlobal.mockResolvedValueOnce({ experiments: { articleFlags: false } })
    expect(await on("editor")).toBe(false)
  })
})
