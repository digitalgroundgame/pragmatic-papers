import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { loadMyArticles, MY_ARTICLES_LIMIT, myArticlesWhere } from "../load"

const writer = { id: 7, roles: ["writer"] } as unknown as User

const requestWith = (who: User | null, docs: unknown[] = []) => {
  const find = vi.fn(async () => ({ docs }))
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

  it("says whether each article's latest version is published", async () => {
    const { req } = requestWith(writer, [
      {
        id: 1,
        title: "Live",
        updatedAt: "2026-12-01",
        publishedAt: "2026-11-30",
        _status: "published",
      },
      {
        id: 2,
        title: "Work in progress",
        updatedAt: "2026-12-02",
        publishedAt: null,
        _status: "draft",
      },
      { id: 3, title: "No status", updatedAt: "2026-12-03", publishedAt: null },
    ])
    expect((await loadMyArticles(req)).map(({ id, status }) => [id, status])).toEqual([
      [1, "published"],
      [2, "draft"],
      [3, "draft"],
    ])
  })
})
