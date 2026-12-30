import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { loadMyArticles, MY_ARTICLES_LIMIT, myArticlesWhere } from "../load"

const writer = { id: 7, roles: ["writer"] } as unknown as User

const requestWith = (
  who: User | null,
  docs: Array<{ id: number } & Record<string, unknown>> = [],
  liveIds: number[] = [],
) => {
  const find = vi
    .fn()
    .mockResolvedValueOnce({ docs })
    .mockResolvedValueOnce({ docs: liveIds.map((id) => ({ id, _status: "published" })) })
  return { req: { user: who, payload: { find } } as unknown as PayloadRequest, find }
}

describe("myArticlesWhere", () => {
  it("matches articles the user is credited on or started", () => {
    expect(myArticlesWhere(writer)).toEqual({
      or: [{ authors: { contains: 7 } }, { createdBy: { equals: 7 } }],
    })
  })
})

describe("loadMyArticles", () => {
  it("reads nothing for someone signed out", async () => {
    const { req, find } = requestWith(null)
    expect(await loadMyArticles(req)).toEqual([])
    expect(find).not.toHaveBeenCalled()
  })

  it("reads the latest drafts as the user, newest first", async () => {
    const { req, find } = requestWith(writer)
    await loadMyArticles(req)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "articles",
        where: myArticlesWhere(writer),
        draft: true,
        overrideAccess: false,
        req,
        sort: "-updatedAt",
        limit: MY_ARTICLES_LIMIT,
      }),
    )
  })

  it("says whether each article is live, and whether it has changes that aren't", async () => {
    const { req, find } = requestWith(
      writer,
      [
        {
          id: 1,
          title: "Live",
          updatedAt: "2026-12-01",
          publishedAt: "2026-11-30",
          _status: "published",
        },
        {
          id: 2,
          title: "Live, edited since",
          updatedAt: "2026-12-02",
          publishedAt: "2026-11-29",
          _status: "draft",
        },
        {
          id: 3,
          title: "Work in progress",
          updatedAt: "2026-12-03",
          publishedAt: null,
          _status: "draft",
        },
        { id: 4, title: "No status", updatedAt: "2026-12-04", publishedAt: null },
      ],
      [1, 2],
    )
    expect((await loadMyArticles(req)).map(({ id, status }) => [id, status])).toEqual([
      [1, "published"],
      [2, "changed"],
      [3, "draft"],
      [4, "draft"],
    ])
    expect(find).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: { in: [1, 2, 3, 4] }, _status: { equals: "published" } },
        overrideAccess: false,
        req,
      }),
    )
    expect(find.mock.lastCall?.[0]).not.toHaveProperty("draft")
  })

  it("skips the second read when the user has no articles", async () => {
    const { req, find } = requestWith(writer)
    expect(await loadMyArticles(req)).toEqual([])
    expect(find).toHaveBeenCalledOnce()
  })
})
