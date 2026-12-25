import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { LivePlatform } from "@/blocks/SocialEmbed/embeds/LiveEmbed/platforms"

const SAVED = {
  bluesky:
    '<blockquote class="bluesky-embed" data-bluesky-uri="at://did/post/1"><p lang="en">Saved text</p></blockquote>',
  reddit:
    '<blockquote class="reddit-embed-bq" style="height:500px"><a href="https://www.reddit.com/r/a/comments/1/b/">Saved text</a></blockquote>',
  twitter: '<blockquote class="twitter-tweet"><p lang="en">Saved text</p></blockquote>',
} satisfies Record<LivePlatform, string>

type Rendered = (event: { target?: Node }) => void

let reachReader: () => void
let addedScripts: HTMLScriptElement[]
const originalObserver = window.IntersectionObserver
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  addedScripts = []
  window.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback) {
      reachReader = () =>
        callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never)
    }
    observe = (): void => undefined
    disconnect = (): void => undefined
  } as unknown as typeof IntersectionObserver
  const append = document.head.append.bind(document.head)
  vi.spyOn(document.head, "append").mockImplementation((...nodes) => {
    for (const node of nodes) {
      if (node instanceof HTMLScriptElement) addedScripts.push(node)
      else append(node)
    }
  })
  fetchMock.mockResolvedValue(new Response("{}"))
  vi.stubGlobal("fetch", fetchMock)
  // Each test gets its own record of which scripts have loaded.
  vi.resetModules()
})

afterEach(() => {
  cleanup()
  window.IntersectionObserver = originalObserver
  delete window.bluesky
  delete window.twttr
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

async function renderEmbed(platform: LivePlatform, enhance = true) {
  const { LiveEmbed } = await import("../embeds/LiveEmbed")
  return render(
    <LiveEmbed id="embed" platform={platform} html={SAVED[platform]} enhance={enhance} />,
  )
}

const stage = () => document.querySelector<HTMLElement>("[inert]")!

async function loadScript(): Promise<void> {
  await waitFor(() => expect(addedScripts).toHaveLength(1))
  await act(async () => addedScripts[0]!.onload?.(new Event("load")))
}

/** Swaps the markup in `root` for a frame, as Bluesky's and Reddit's scripts do. */
function addFrame(root: ParentNode): void {
  root.querySelector("blockquote")!.replaceWith(document.createElement("iframe"))
}

function postFromCard(origin: string, data: unknown, source?: Window | null): void {
  const frame = document.querySelector("iframe")
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", { origin, data, source: source ?? frame!.contentWindow }),
    )
  })
}

function stubX(load: (root: HTMLElement, rendered: Rendered) => void) {
  const unbind = vi.fn()
  let rendered: Rendered = () => undefined
  window.twttr = {
    events: { bind: (_name, listener) => (rendered = listener), unbind },
    widgets: { load: (root) => load(root!, (event) => act(() => rendered(event))) },
  }
  return { unbind }
}

describe("LiveEmbed", () => {
  it.each(["bluesky", "reddit", "twitter"] as const)(
    "asks nothing of %s until the reader is near",
    async (platform) => {
      await renderEmbed(platform)
      expect(addedScripts).toHaveLength(0)
      expect(fetchMock).not.toHaveBeenCalled()

      await act(async () => reachReader())
      await waitFor(() => expect(addedScripts).toHaveLength(1))
    },
  )

  it("only shows the saved text of a post that isn't to be enhanced", async () => {
    await renderEmbed("twitter", false)
    await act(async () => reachReader())
    expect(screen.getByText("Saved text")).toBeInTheDocument()
    expect(stage()).not.toBeInTheDocument()
    expect(addedScripts).toHaveLength(0)
  })

  it.each(["bluesky", "reddit", "twitter"] as const)(
    "hides the saved text from %s's script, which converts all it finds on the page",
    async (platform) => {
      await renderEmbed(platform)
      const quote = screen.getByText("Saved text").closest("blockquote")!
      expect(quote.getAttributeNames()).toEqual([])
    },
  )

  it.each(["bluesky", "reddit", "twitter"] as const)(
    "keeps the saved text when %s's script is blocked",
    async (platform) => {
      await renderEmbed(platform)
      await act(async () => reachReader())
      await waitFor(() => expect(addedScripts).toHaveLength(1))
      await act(async () => addedScripts[0]!.onerror?.(new Event("error")))
      expect(screen.getByText("Saved text")).toBeInTheDocument()
      expect(stage()).toBeEmptyDOMElement()
    },
  )

  it("swaps in Bluesky's card once it reports its height", async () => {
    await renderEmbed("bluesky")
    await act(async () => reachReader())
    window.bluesky = { scan: (root) => addFrame(root!) }
    await loadScript()
    expect(fetchMock.mock.calls[0]![0]).toEqual(
      new URL("https://embed.bsky.app/oembed?url=at%3A%2F%2Fdid%2Fpost%2F1"),
    )

    postFromCard("https://example.com", { height: 300 })
    postFromCard("https://embed.bsky.app", { height: 300 }, window)
    postFromCard("https://embed.bsky.app", {})
    expect(screen.getByText("Saved text")).toBeInTheDocument()

    postFromCard("https://embed.bsky.app", { height: 300 })
    expect(screen.queryByText("Saved text")).not.toBeInTheDocument()
    expect(stage()).not.toBeInTheDocument()
    expect(document.querySelector("iframe")).toBeInTheDocument()
  })

  it("keeps the saved text of a post deleted from Bluesky", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }))
    await renderEmbed("bluesky")
    await act(async () => reachReader())
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(addedScripts).toHaveLength(0)
    expect(screen.getByText("Saved text")).toBeInTheDocument()
  })

  it("swaps in Reddit's card once it reports its height", async () => {
    await renderEmbed("reddit")
    await act(async () => reachReader())
    addFrame(stage())
    await loadScript()

    postFromCard("https://embed.reddit.com", JSON.stringify({ type: "metadata.embed" }))
    expect(screen.getByText("Saved text")).toBeInTheDocument()

    postFromCard("https://embed.reddit.com", JSON.stringify({ type: "resize.embed", data: 400 }))
    expect(screen.queryByText("Saved text")).not.toBeInTheDocument()
  })

  it("swaps in X's card once it's drawn, and ignores other posts' cards", async () => {
    await renderEmbed("twitter")
    await act(async () => reachReader())
    let rendered: Rendered = () => undefined
    let root = document.body
    stubX((...args) => ([root, rendered] = args))
    await loadScript()

    rendered({ target: document.body })
    expect(screen.getAllByText("Saved text")).toHaveLength(2)

    const card = document.createElement("div")
    root.replaceChildren(card)
    rendered({ target: card })
    expect(screen.queryByText("Saved text")).not.toBeInTheDocument()
    expect(card).toBeInTheDocument()
  })

  it("keeps the saved text when X leaves the post undrawn", async () => {
    await renderEmbed("twitter")
    await act(async () => reachReader())
    stubX((root, rendered) => rendered({ target: root.querySelector("blockquote")! }))
    await loadScript()
    expect(screen.getByText("Saved text")).toBeInTheDocument()
    expect(stage()).toBeEmptyDOMElement()
  })

  it.each([
    ["with a card of its own to load", true],
    ["that isn't to be enhanced", false],
  ])("shows the saved text of a post swapped in %s", async (_, enhance) => {
    const { LiveEmbed } = await import("../embeds/LiveEmbed")
    const { rerender } = await renderEmbed("twitter")
    await act(async () => reachReader())
    stubX((root, rendered) => {
      const card = document.createElement("div")
      root.replaceChildren(card)
      rendered({ target: card })
    })
    await loadScript()
    expect(screen.queryByText("Saved text")).not.toBeInTheDocument()

    // The new post's card never loads.
    stubX(() => undefined)
    const html = SAVED.twitter.replace("Saved text", "Next post")
    await act(async () =>
      rerender(<LiveEmbed id="embed" platform="twitter" html={html} enhance={enhance} />),
    )
    const saved = screen.getAllByText("Next post").filter((element) => !element.closest("[inert]"))
    expect(saved).toHaveLength(1)
    expect(stage() !== null).toBe(enhance)
  })

  it("loads the card at the embed where the window can't hold it", async () => {
    await renderEmbed("twitter")
    vi.spyOn(stage(), "getBoundingClientRect").mockReturnValue(new DOMRect(0, -900))
    await act(async () => reachReader())
    expect(stage()).toHaveStyle({ position: "absolute" })
  })

  it("abandons the card when the reader leaves the page", async () => {
    const { unmount } = await renderEmbed("twitter")
    await act(async () => reachReader())
    const load = vi.fn()
    const { unbind } = stubX(load)
    await loadScript()
    expect(load).toHaveBeenCalledOnce()
    unmount()
    expect(unbind).toHaveBeenCalledOnce()
  })

  it("doesn't start a card for a reader who left while the script loaded", async () => {
    const { unmount } = await renderEmbed("twitter")
    await act(async () => reachReader())
    const load = vi.fn()
    stubX(load)
    unmount()
    await loadScript()
    expect(load).not.toHaveBeenCalled()
  })
})
