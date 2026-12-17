import { describe, expect, it } from "vitest"

import { claimName, sharedName } from "../names"

describe("sharedName", () => {
  it("names a part of an article's page", () => {
    expect(sharedName("/articles/the-case", "image")).toBe("articles-the-case-image")
    expect(sharedName("/articles/the-case", "title")).toBe("articles-the-case-title")
  })

  it("names a part of a volume's page", () => {
    expect(sharedName("/volumes/56", "title")).toBe("volumes-56-title")
  })

  it("ignores a trailing slash", () => {
    expect(sharedName("/articles/the-case/", "title")).toBe("articles-the-case-title")
  })

  it("keeps the name a valid CSS ident", () => {
    expect(sharedName("/articles/Café_Ünïcode.2", "title")).toBe("articles-caf-n-code-2-title")
  })

  it.each([
    "/",
    "/about",
    "/topics/economy",
    "/articles",
    "/articles/a/b",
    "https://x.com/articles/a",
  ])("gives %s no name", (path) => {
    expect(sharedName(path, "image")).toBeNull()
  })
})

describe("claimName", () => {
  it("hands a name out once", () => {
    const claimed = new Set<string>()
    expect(claimName(claimed, "articles-a-title")).toBe(true)
    expect(claimName(claimed, "articles-a-title")).toBe(false)
    expect(claimName(claimed, "articles-b-title")).toBe(true)
  })
})
