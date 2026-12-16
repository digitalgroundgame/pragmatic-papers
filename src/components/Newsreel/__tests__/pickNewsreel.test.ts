import { describe, expect, it } from "vitest"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

import { NEWSREEL_COUNT, pickNewsreel } from "../pickNewsreel"

const image = { id: 1, mimeType: "image/jpeg" } as RecommendedArticleCandidate["metaImage"]

function candidate(
  slug: string,
  engagementScore: number,
  withImage = true,
): RecommendedArticleCandidate {
  return {
    slug,
    title: slug,
    metaImage: withImage ? image : null,
    metaDescription: null,
    publishedAt: null,
    engagementScore,
  }
}

const slugs = (picks: RecommendedArticleCandidate[]) => picks.map((p) => p.slug)

describe("pickNewsreel", () => {
  it("leaves out the article being read", () => {
    expect(slugs(pickNewsreel([candidate("a", 3), candidate("b", 2)], "a"))).toEqual(["b"])
  })

  it("puts the most engaging first", () => {
    const picks = pickNewsreel([candidate("low", 1), candidate("high", 9)], "x")
    expect(slugs(picks)).toEqual(["high", "low"])
  })

  it("puts articles with a picture ahead of those without", () => {
    const picks = pickNewsreel([candidate("bare", 9, false), candidate("pictured", 1)], "x")
    expect(slugs(picks)).toEqual(["pictured", "bare"])
  })

  it("keeps the ranking's order on a tie", () => {
    expect(slugs(pickNewsreel([candidate("first", 2), candidate("second", 2)], "x"))).toEqual([
      "first",
      "second",
    ])
  })

  it("takes at most five", () => {
    const many = Array.from({ length: 8 }, (_, i) => candidate(`a${i}`, i))
    expect(pickNewsreel(many, "x")).toHaveLength(NEWSREEL_COUNT)
  })

  it("skips candidates without a slug", () => {
    expect(pickNewsreel([candidate("", 9)], "x")).toEqual([])
  })
})
