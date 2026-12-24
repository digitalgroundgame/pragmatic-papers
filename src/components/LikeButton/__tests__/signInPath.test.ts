import { describe, expect, it } from "vitest"

import { articleToReturnTo, signInToLike } from "../signInPath"

describe("signInToLike", () => {
  it("leads to Join and back to the article's Like button", () => {
    const path = signInToLike("the-case-for-ranked-choice")
    expect(path).toBe("/join?article=the-case-for-ranked-choice")
    expect(articleToReturnTo(new URL(path, "https://example.com").search)).toEqual({
      slug: "the-case-for-ranked-choice",
      path: "/articles/the-case-for-ranked-choice#like",
    })
  })
})

describe("articleToReturnTo", () => {
  it.each([
    "",
    "?article=",
    "?article=https://evil.example",
    "?article=//evil.example",
    "?article=../admin",
    "?article=a%2Fb",
    "?article=a%3Fb",
  ])("ignores %j", (search) => {
    expect(articleToReturnTo(search)).toBeNull()
  })
})
