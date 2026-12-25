// @vitest-environment ./tests/setup/node-environment.ts
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { SocialEmbedBlock } from "@/payload-types"

import { YouTubeEmbedBlock } from "../embeds/YouTubeEmbed"

const render = (props: Partial<SocialEmbedBlock> = {}) =>
  renderToStaticMarkup(
    <>
      {YouTubeEmbedBlock({
        blockType: "socialEmbed",
        platform: "youtube",
        url: "https://youtu.be/abc",
        ...props,
      })}
    </>,
  )

afterEach(() => {
  vi.restoreAllMocks()
})

describe("YouTubeEmbedBlock", () => {
  it("plays a video that has no snapshot, without calling YouTube", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const html = render()

    expect(html).toContain('src="https://www.youtube.com/embed/abc')
    expect(html).toContain('title="YouTube video"')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("names the player after the video", () => {
    expect(render({ snapshot: { status: "ok", title: "Debate night" } })).toContain(
      'title="Debate night"',
    )
  })

  it("still plays when YouTube only failed to answer the save", () => {
    expect(render({ snapshot: { status: "error" } })).toContain("<iframe")
  })

  it.each(["not_found", "forbidden"] as const)("shows a notice for a %s video", (status) => {
    const html = render({ snapshot: { status } })
    expect(html).toContain("This video is unavailable.")
    expect(html).not.toContain("<iframe")
  })

  it("shows a notice for a link with no video in it", () => {
    const html = render({ url: "https://www.youtube.com/@channel" })
    expect(html).toContain("Invalid URL")
    expect(html).not.toContain("<iframe")
  })
})
