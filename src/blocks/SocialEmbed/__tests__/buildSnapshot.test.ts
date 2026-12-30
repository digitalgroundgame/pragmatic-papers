import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { buildSnapshot } from "../helpers/buildSnapshot"

const fetchMock = vi.fn()
vi.stubGlobal("fetch", fetchMock)

const NOW = "2026-06-01T00:00:00.000Z"

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date(NOW))
})

afterEach(() => {
  fetchMock.mockReset()
  vi.useRealTimers()
})

describe("buildSnapshot", () => {
  it("snapshots a rich embed with sanitized html", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        type: "rich",
        version: "1.0",
        html: '<blockquote class="twitter-tweet"><p>Hi</p></blockquote><script></script>',
        width: 550,
        height: null,
        provider_name: "Twitter",
        provider_url: "https://twitter.com",
        author_name: "Jack",
        author_url: "https://twitter.com/jack",
        url: "https://twitter.com/jack/status/20",
      }),
    )

    const snapshot = await buildSnapshot({
      platform: "twitter",
      url: "https://x.com/jack/status/20",
      hideMedia: true,
      hideThread: false,
    })

    expect(snapshot).toEqual({
      url: "https://x.com/jack/status/20",
      status: "ok",
      providerName: "Twitter",
      providerURL: "https://twitter.com",
      authorName: "Jack",
      authorURL: "https://twitter.com/jack",
      title: undefined,
      html: '<blockquote class="twitter-tweet"><p>Hi</p></blockquote>',
      thumbnailURL: undefined,
      fetchedAt: NOW,
    })
    const [requested] = fetchMock.mock.calls[0] as [URL]
    expect(requested.searchParams.get("hide_media")).toBe("true")
    expect(requested.searchParams.get("hide_thread")).toBe("false")
  })

  it("records a video's thumbnail and skips html for non-rich responses", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        type: "video",
        version: "1.0",
        html: "<iframe></iframe>",
        title: "A video",
        thumbnail_url: "https://i.ytimg.com/vi/abc/hq.jpg",
        thumbnail_width: 480,
        thumbnail_height: 360,
      }),
    )

    const snapshot = await buildSnapshot({ platform: "youtube", url: "https://youtu.be/abc" })

    expect(snapshot).toMatchObject({
      status: "ok",
      title: "A video",
      html: undefined,
      thumbnailURL: "https://i.ytimg.com/vi/abc/hq.jpg",
    })
    const [requested] = fetchMock.mock.calls[0] as [URL]
    expect(requested.searchParams.has("hide_media")).toBe(false)
  })

  it("keeps the post's text and records that it's gone", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 403, statusText: "Forbidden" }))
    const previous = {
      url: "https://www.reddit.com/r/a/comments/1",
      status: "ok" as const,
      title: "Old",
      html: '<blockquote class="reddit-embed-bq"><a href="https://www.reddit.com/r/a">old</a></blockquote>',
    }

    const snapshot = await buildSnapshot({
      platform: "reddit",
      url: "https://www.reddit.com/r/a/comments/1",
      snapshot: previous,
    })

    expect(snapshot).toEqual({ ...previous, status: "forbidden", fetchedAt: NOW })
  })

  const OLD_POST = {
    url: "https://x.com/a/status/1",
    status: "ok" as const,
    title: "Old",
    html: '<blockquote class="twitter-tweet"><p>Old post</p></blockquote>',
    fetchedAt: "2026-01-01T00:00:00.000Z",
  }

  it.each([429, 503])("leaves a good snapshot alone when the platform answers %i", async (code) => {
    fetchMock.mockResolvedValue(new Response("", { status: code }))

    expect(
      await buildSnapshot({ platform: "twitter", url: OLD_POST.url, snapshot: OLD_POST }),
    ).toEqual(OLD_POST)
  })

  it.each([404, 503])(
    "drops the last post's snapshot when a new link's fetch answers %i",
    async (code) => {
      fetchMock.mockResolvedValue(new Response("", { status: code }))
      const url = "https://x.com/a/status/2"

      expect(await buildSnapshot({ platform: "twitter", url, snapshot: OLD_POST })).toEqual({
        url,
        status: code === 404 ? "not_found" : "error",
        fetchedAt: NOW,
      })
    },
  )

  it("drops a snapshot that doesn't say which link it's from when the fetch fails", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 503 }))
    const { url, ...unknown } = OLD_POST

    expect(await buildSnapshot({ platform: "twitter", url, snapshot: unknown })).toEqual({
      url,
      status: "error",
      fetchedAt: NOW,
    })
  })

  it("sanitizes the snapshot it keeps, which came with the save", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 403, statusText: "Forbidden" }))

    const snapshot = await buildSnapshot({
      platform: "twitter",
      url: "https://x.com/a/status/1",
      snapshot: {
        url: "https://x.com/a/status/1",
        status: "ok",
        html: '<blockquote class="twitter-tweet"><p>Hi</p></blockquote><img src="x" onerror="alert(1)"><script>alert(1)</script>',
      },
    })

    expect(snapshot.status).toBe("forbidden")
    expect(snapshot.html).toBe('<blockquote class="twitter-tweet"><p>Hi</p></blockquote>')
  })

  it("records a generic error for an invalid URL", async () => {
    const snapshot = await buildSnapshot({ platform: "bluesky", url: "https://example.com" })

    expect(snapshot).toEqual({ url: "https://example.com", status: "error", fetchedAt: NOW })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("marks a platform without an adapter as not found", async () => {
    expect(await buildSnapshot({ platform: "mastodon" as never, url: "https://x" })).toEqual({
      status: "not_found",
      title: "No adapter found",
      fetchedAt: NOW,
    })
    expect(
      await buildSnapshot({
        platform: "mastodon" as never,
        url: "https://x",
        snapshot: { title: "Kept" },
      }),
    ).toMatchObject({ title: "Kept" })
  })
})
