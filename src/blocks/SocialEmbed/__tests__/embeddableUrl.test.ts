import { describe, expect, it } from "vitest"

import { getAdapter } from "../adapters"
import { embeddablePlatform } from "../helpers/embeddableUrl"
import { validateURL } from "../hooks/validateURL"

describe("embeddablePlatform", () => {
  it.each([
    ["https://x.com/a/status/20", "twitter"],
    ["https://www.x.com/a/status/20", "twitter"],
    ["https://www.youtube.com/shorts/abc", "youtube"],
    ["https://m.youtube.com/watch?v=abc", "youtube"],
    ["https://old.reddit.com/r/a/comments/1/x/", "reddit"],
    ["https://www.tiktok.com/@a/video/123", "tiktok"],
    ["  https://bsky.app/profile/a/post/1  ", "bluesky"],
  ] as const)("accepts %j, as its adapter and the save check do", (url, platform) => {
    expect(embeddablePlatform(url)).toBe(platform)
    expect(getAdapter(platform)?.isValidUrl(url)).toBe(true)
    expect(validateURL(url)).toBe(true)
  })

  it.each([
    "https://x.com/a",
    "https://www.youtube.com/@channel",
    "https://www.reddit.com/r/a/",
    "https://www.reddit.com/r/a/s/AbC",
    "https://www.tiktok.com/t/ZMabc/",
    "https://www.tiktok.com/@a/photo/123",
    "https://bsky.app/profile/a",
    "https://example.com/a/status/20",
  ])("turns down %s, and the save says why", (url) => {
    expect(embeddablePlatform(url)).toBeNull()
    expect(validateURL(url)).toMatch(/can't embed this link/)
  })
})

describe("validateURL", () => {
  it.each(["", "  ", null, undefined])("asks for a link when given %j", (value) => {
    expect(validateURL(value)).toBe("Paste the post's link.")
  })
})
