import { describe, expect, it } from "vitest"

import { legacyPageRedirect, paginatedPath, parsePageParam } from "@/utilities/pagination"

describe("paginatedPath", () => {
  it("leaves the first page at the listing's own path", () => {
    expect(paginatedPath("/topics", 1)).toBe("/topics")
  })

  it("puts a later page under the listing, so each page is a path of its own", () => {
    expect(paginatedPath("/topics/economy", 3)).toBe("/topics/economy/page/3")
    expect(paginatedPath("/", 2)).toBe("/page/2")
  })

  it("ignores page numbers no listing has", () => {
    for (const page of [0, -2, 2.5, Number.NaN]) {
      expect(paginatedPath("/contributors", page)).toBe("/contributors")
    }
  })
})

describe("parsePageParam", () => {
  it("reads a listing's own route, which has no page segment, as page 1", () => {
    expect(parsePageParam(undefined)).toBe(1)
  })

  it("reads a whole number", () => {
    expect(parsePageParam("1")).toBe(1)
    expect(parsePageParam("12")).toBe(12)
  })

  // Each would be a second address for a page that already has one.
  it.each(["0", "02", "2.0", "-1", "two", "", "1e3", "99999999999999999999"])(
    "rejects %j",
    (param) => {
      expect(parsePageParam(param)).toBeNull()
    },
  )
})

describe("legacyPageRedirect", () => {
  const redirect = (url: string): string | null => {
    const { pathname, searchParams } = new URL(url, "https://pragmaticpapers.com")
    return legacyPageRedirect(pathname, searchParams)
  }

  it.each([
    ["/topics?p=2", "/topics/page/2"],
    ["/topics/economy?p=3", "/topics/economy/page/3"],
    ["/contributors?p=2", "/contributors/page/2"],
    ["/contributors/jane-doe?p=4", "/contributors/jane-doe/page/4"],
    ["/volumes?p=2", "/volumes/page/2"],
    ["/topics/economy/?p=3", "/topics/economy/page/3"],
  ])("sends %s to %s", (from, to) => {
    expect(redirect(from)).toBe(to)
  })

  it("sends the first page, or a page number that never worked, to the listing", () => {
    expect(redirect("/topics?p=1")).toBe("/topics")
    expect(redirect("/topics?p=abc")).toBe("/topics")
    expect(redirect("/topics?p=")).toBe("/topics")
  })

  it("keeps the rest of the query", () => {
    expect(redirect("/topics?utm_source=x&p=2")).toBe("/topics/page/2?utm_source=x")
  })

  it.each([
    "/topics",
    "/topics?page=2",
    "/search?q=turnout&p=2",
    "/admin?p=2",
    "/?p=2",
    "/articles/some-article?p=2",
    "/topics/economy/page/2?p=3",
    "/favicon.ico?p=2",
  ])("leaves %s alone", (url) => {
    expect(redirect(url)).toBeNull()
  })
})
