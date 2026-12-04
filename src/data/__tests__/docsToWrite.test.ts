import { describe, expect, it, vi } from "vitest"

const { openIssues, cached } = vi.hoisted(() => ({
  openIssues: vi.fn(),
  // Kept by hand: the setup clears mocks' calls before each test, after the import made it.
  cached: [] as unknown[][],
}))
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown, ...rest: unknown[]) => {
    cached.push(rest)
    return fn
  },
}))
vi.mock("@/integrations", () => ({ siteRepo: { openIssues } }))

import { readDocsToWriteLists } from "../docsToWrite"

const issue = (number: number, body: string) => ({
  number,
  title: `Issue ${number}`,
  body,
  url: `https://github.com/o/r/issues/${number}`,
  updatedAt: "2026-12-03T20:00:00Z",
})

describe("readDocsToWriteLists", () => {
  it("reads the labeled issues and keeps only the workflow's lists", async () => {
    const list = issue(1601, "items\n\n<!-- docs-to-write:after=2.11.0 -->")
    openIssues.mockResolvedValue([list, issue(1602, "Someone labeled this by hand")])
    expect(await readDocsToWriteLists()).toEqual([list])
    expect(openIssues).toHaveBeenCalledWith("docs to write")
  })

  it("throws what GitHub said, from a result the cache keeps", async () => {
    openIssues.mockRejectedValue(new Error("GET … → 403: rate limit"))
    await expect(readDocsToWriteLists()).rejects.toThrow("GET … → 403: rate limit")
    openIssues.mockRejectedValue("offline")
    await expect(readDocsToWriteLists()).rejects.toThrow("offline")
  })

  it("is cached across requests for 15 minutes", () => {
    expect(cached).toEqual([[["docs-to-write-lists"], { revalidate: 900 }]])
  })
})
