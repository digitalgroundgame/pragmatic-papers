import { describe, expect, it } from "vitest"

import { sourceSite } from ".."

describe("sourceSite", () => {
  it("keeps only the host, without www", () => {
    expect(sourceSite("https://www.nytimes.com/2026/01/01/politics/vote.html")).toBe("nytimes.com")
    expect(sourceSite("https://en.wikipedia.org/wiki/Footnote")).toBe("en.wikipedia.org")
  })

  it("reads a path on this site as this site", () => {
    expect(sourceSite("/articles/a-story")).toBe(new URL(window.location.href).hostname)
  })
})
