import { describe, expect, it, vi } from "vitest"

import { sourceSite } from ".."

describe("sourceSite", () => {
  it("keeps only the host, without www", () => {
    expect(sourceSite("https://www.nytimes.com/2026/01/01/politics/vote.html")).toBe("nytimes.com")
    expect(sourceSite("https://en.wikipedia.org/wiki/Footnote")).toBe("en.wikipedia.org")
  })

  it("reads a path on this site as this site", () => {
    vi.stubEnv("SERVER_URL", "https://www.pragmaticpapers.com")
    try {
      expect(sourceSite("/articles/a-story")).toBe("pragmaticpapers.com")
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("shows what was typed when there's no host to show", () => {
    expect(sourceSite("www.senate.gov/votes/123")).toBe("www.senate.gov/votes/123")
    expect(sourceSite("mailto:tips@example.com")).toBe("mailto:tips@example.com")
  })
})
