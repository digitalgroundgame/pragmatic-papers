import { describe, expect, it } from "vitest"

import { pageTitle, renamedTitle } from "../siteName"

describe("pageTitle", () => {
  it("puts the site's name after the page's", () => {
    expect(pageTitle("Search", "The Daily Pragmatist")).toBe("Search | The Daily Pragmatist")
  })
})

describe("renamedTitle", () => {
  it.each([
    ["The Case | The Pragmatic Papers", "The Case | The Daily Pragmatist"],
    ["The Pragmatic Papers", "The Daily Pragmatist"],
    ["The Case", "The Case"],
    ["Why The Pragmatic Papers exists", "Why The Pragmatic Papers exists"],
  ])("%s", (stored, expected) => {
    expect(renamedTitle(stored, "The Daily Pragmatist")).toBe(expected)
  })

  it("changes nothing under the default name", () => {
    const stored = "The Case | The Pragmatic Papers"
    expect(renamedTitle(stored, "The Pragmatic Papers")).toBe(stored)
  })
})
