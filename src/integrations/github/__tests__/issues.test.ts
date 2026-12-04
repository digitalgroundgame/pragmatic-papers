import { describe, expect, it, vi } from "vitest"

import { openIssues } from "../issues"

const issue = (number: number, extra: Record<string, unknown> = {}) => ({
  number,
  title: `Issue ${number}`,
  body: "text",
  html_url: `https://github.com/o/r/issues/${number}`,
  updated_at: "2026-12-03T20:00:00Z",
  ...extra,
})

describe("openIssues", () => {
  it("asks for the label's open issues, newest update first, and leaves out PRs", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json([issue(1), issue(2, { pull_request: {} }), issue(3, { body: null })]),
    )
    const issues = await openIssues({ repo: "o/r", label: "docs to write", fetchImpl })
    expect(issues).toEqual([
      {
        number: 1,
        title: "Issue 1",
        body: "text",
        url: "https://github.com/o/r/issues/1",
        updatedAt: "2026-12-03T20:00:00Z",
      },
      {
        number: 3,
        title: "Issue 3",
        body: "",
        url: "https://github.com/o/r/issues/3",
        updatedAt: "2026-12-03T20:00:00Z",
      },
    ])
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(
      "https://api.github.com/repos/o/r/issues?labels=docs+to+write&state=open&sort=updated&per_page=100",
    )
    expect(init.headers).not.toHaveProperty("Authorization")
  })

  it("sends the token when there is one, and throws on a failed request", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 403 }))
    await expect(openIssues({ repo: "o/r", label: "x", token: "t", fetchImpl })).rejects.toThrow(
      "403",
    )
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).toHaveProperty("Authorization", "Bearer t")
  })
})
