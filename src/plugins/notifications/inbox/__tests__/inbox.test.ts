// @vitest-environment node
import type { Payload } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  clearNotices,
  INBOX_LIMIT,
  INBOX_SLUG,
  inboxSource,
  notify,
  type Notice,
  updateNotices,
} from ".."

const notice: Notice = {
  type: "article-published",
  key: "5",
  title: "Your article is live",
  href: "/articles/big-news",
  date: "2026-12-15T12:00:00.000Z",
}

const fakePayload = (told: unknown[] = []) => {
  const find = vi.fn().mockResolvedValue({ docs: told.map((user) => ({ user })) })
  const create = vi.fn().mockResolvedValue({})
  return { payload: { find, create } as unknown as Payload, find, create }
}

afterEach(() => {
  vi.clearAllMocks()
})

describe("notify", () => {
  it("adds a notice for each user, once each", async () => {
    const { payload, find, create } = fakePayload()
    await expect(notify({ payload }, [3, 4, 3], notice)).resolves.toBe(2)

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: INBOX_SLUG,
        where: {
          and: [
            { type: { equals: "article-published" } },
            { key: { equals: "5" } },
            { user: { in: [3, 4] } },
          ],
        },
        overrideAccess: true,
      }),
    )
    expect(create.mock.calls.map(([args]) => args.data)).toEqual([
      { ...notice, user: 3 },
      { ...notice, user: 4 },
    ])
  })

  it("skips users already told, whether the row holds an id or a populated user", async () => {
    const { payload, create } = fakePayload([3, { id: 4 }, null])
    await expect(notify({ payload }, [3, 4, 5], notice)).resolves.toBe(1)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]![0].data.user).toBe(5)
  })

  it("passes the hook's request on, so the rows join its transaction", async () => {
    const { payload, find, create } = fakePayload()
    const req = { id: "req" } as never
    await notify({ payload, req }, [3], notice)
    expect(find.mock.calls[0]![0].req).toBe(req)
    expect(create.mock.calls[0]![0].req).toBe(req)
  })

  it("does nothing without users", async () => {
    const { payload, find } = fakePayload()
    await expect(notify({ payload }, [], notice)).resolves.toBe(0)
    expect(find).not.toHaveBeenCalled()
  })
})

describe("updateNotices and clearNotices", () => {
  const where = {
    and: [{ type: { equals: "article-published" } }, { key: { equals: "5" } }],
  }

  it("changes every user's notice about a key", async () => {
    const update = vi.fn().mockResolvedValue({ docs: [] })
    const req = { id: "req" } as never
    await updateNotices(
      { payload: { update } as unknown as Payload, req },
      { type: "article-published", key: "5" },
      { href: "/articles/renamed" },
    )
    expect(update).toHaveBeenCalledWith({
      collection: INBOX_SLUG,
      where,
      data: { href: "/articles/renamed" },
      overrideAccess: true,
      req,
    })
  })

  it("removes every user's notice about a key", async () => {
    const remove = vi.fn().mockResolvedValue({ docs: [] })
    await clearNotices(
      { payload: { delete: remove } as unknown as Payload },
      { type: "article-published", key: "5" },
    )
    expect(remove).toHaveBeenCalledWith({
      collection: INBOX_SLUG,
      where,
      overrideAccess: true,
      req: undefined,
    })
  })
})

describe("inboxSource", () => {
  const type = { slug: "article-published", label: "My articles published" }

  it("lists the user's own notices of its type, newest first", async () => {
    const find = vi.fn().mockResolvedValue({
      docs: [
        { key: "5", title: "Live", summary: "Read it", href: "/articles/a", date: "2026-12-15" },
        { key: "4", title: "Older", summary: null, href: "/articles/b", date: "2026-12-14" },
      ],
    })
    const source = inboxSource({ type })
    const items = await source.itemsFor({
      payload: { find } as unknown as Payload,
      user: { id: 3 },
    } as never)

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: INBOX_SLUG,
        where: { and: [{ user: { equals: 3 } }, { type: { equals: "article-published" } }] },
        sort: "-date",
        limit: INBOX_LIMIT,
      }),
    )
    expect(items).toEqual([
      { id: "5", title: "Live", summary: "Read it", href: "/articles/a", date: "2026-12-15" },
      { id: "4", title: "Older", href: "/articles/b", date: "2026-12-14" },
    ])
    expect(source.type).toBe(type)
  })
})
