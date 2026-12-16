import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { loadRecommendedCandidates, resetRecommendedCandidates } from "../candidates"

const candidates = [{ slug: "a", title: "A", engagementScore: 1 }]

describe("loadRecommendedCandidates", () => {
  beforeEach(() => resetRecommendedCandidates())
  afterEach(() => vi.unstubAllGlobals())

  it("fetches once for every section that asks", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates })))
    vi.stubGlobal("fetch", fetchMock)
    const [first, second] = await Promise.all([
      loadRecommendedCandidates("a"),
      loadRecommendedCandidates("a"),
    ])
    expect(first).toEqual(candidates)
    expect(second).toBe(first)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("forgets a failed request, so the next caller retries", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates })))
    vi.stubGlobal("fetch", fetchMock)
    await expect(loadRecommendedCandidates("a")).rejects.toThrow("500")
    await expect(loadRecommendedCandidates("a")).resolves.toEqual(candidates)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("fetches afresh for the next article", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates })))
    vi.stubGlobal("fetch", fetchMock)
    await loadRecommendedCandidates("a")
    await loadRecommendedCandidates("b")
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
