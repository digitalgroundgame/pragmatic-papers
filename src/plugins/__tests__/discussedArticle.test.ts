import type { PayloadRequest } from "payload"
import { beforeEach, expect, it, vi } from "vitest"

import { discussedArticle } from "../discussedArticle"

const find = vi.fn()
const switches = { comments: true, sso: true }
const req = {
  payload: { find, findGlobal: async () => ({ switches }) },
} as unknown as PayloadRequest

/** What the site has: who the comments are on, and its published articles, newest first. */
const site = (targets: number[], articles: { id: number; commenting?: string }[]) =>
  find.mockImplementation(async ({ collection, where }) => {
    if (collection === "comments") return { docs: targets.map((target) => ({ target })) }
    const ids = where.and?.[0].id.in as number[] | undefined
    return { docs: articles.filter(({ id }) => !ids || ids.includes(id)) }
  })

beforeEach(() => {
  find.mockReset()
  switches.comments = true
})

it("finds the article with the most of the latest comments that still takes them", async () => {
  site([3, 1, 1, 2, 2, 2], [{ id: 3 }, { id: 2, commenting: "locked" }, { id: 1 }])
  expect(await discussedArticle(req)).toBe(1)
})

it("falls back to the newest article that takes them", async () => {
  site([], [{ id: 5, commenting: "off" }, { id: 4 }])
  expect(await discussedArticle(req)).toBe(4)
  site([5], [{ id: 5, commenting: "off" }])
  expect(await discussedArticle(req)).toBeNull()
})

it("finds none while comments are off", async () => {
  switches.comments = false
  expect(await discussedArticle(req)).toBeNull()
  expect(find).not.toHaveBeenCalled()
})
