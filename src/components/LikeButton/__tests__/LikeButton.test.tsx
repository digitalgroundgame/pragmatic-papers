import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { sendGAEvent } from "@next/third-parties/google"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Likes } from "@/plugins/likes"

import { LikeButton } from ".."

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }))

const fetchMock = vi.fn<typeof fetch>()
let scrollNear: () => void

const likes = (over: Partial<Likes> = {}) =>
  Response.json({ count: 12, liked: false, signedIn: true, ...over })

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        scrollNear = () =>
          callback([{ isIntersecting: true }] as IntersectionObserverEntry[], {} as never)
      }
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.mocked(sendGAEvent).mockReset()
  vi.unstubAllGlobals()
})

const button = () => screen.getByRole("button", { name: /^Like/ })

/** Renders the button with the likes the server answers first. */
async function load(over?: Partial<Likes>) {
  fetchMock.mockResolvedValueOnce(likes(over))
  render(<LikeButton articleId={10} slug="an-article" />)
  await act(async () => scrollNear())
}

describe("LikeButton", () => {
  it("asks for the likes only once the reader scrolls near", async () => {
    fetchMock.mockResolvedValueOnce(likes({ liked: true }))
    render(<LikeButton articleId={10} slug="an-article" />)
    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => scrollNear())
    expect(fetchMock).toHaveBeenCalledWith("/api/likes/10", { credentials: "same-origin" })
    expect(button()).toHaveTextContent("Like 12")
    expect(button()).toHaveAttribute("aria-pressed", "true")
  })

  it("shows no number while the count is held back", async () => {
    await load({ count: null })
    expect(button()).toHaveTextContent(/^Like$/)
  })

  it("likes at once, then shows what the server counted", async () => {
    await load()
    let answer!: (response: Response) => void
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))

    fireEvent.click(button())
    expect(button()).toHaveAttribute("aria-pressed", "true")
    expect(button()).toHaveTextContent("Like 13")
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/likes/10",
      expect.objectContaining({ method: "POST", body: '{"liked":true}' }),
    )
    // A second tap while the first is saving sends nothing.
    fireEvent.click(button())
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await act(async () => answer(likes({ liked: true, count: 15 })))
    expect(button()).toHaveTextContent("Like 15")
    expect(sendGAEvent).toHaveBeenCalledExactlyOnceWith("event", "like", {
      content_type: "article",
      item_id: "an-article",
    })
  })

  it("takes a like back, without reporting it as one", async () => {
    await load({ liked: true })
    fetchMock.mockResolvedValueOnce(likes({ count: 11 }))
    fireEvent.click(button())
    await waitFor(() => expect(button()).toHaveTextContent("Like 11"))
    expect(button()).toHaveAttribute("aria-pressed", "false")
    expect(sendGAEvent).not.toHaveBeenCalled()
  })

  it.each([
    ["the server fails", () => Promise.resolve(Response.json({}, { status: 500 }))],
    ["the reader is offline", () => Promise.reject(new Error("offline"))],
  ])("puts the like back and says so when %s", async (_when, answer) => {
    await load()
    fetchMock.mockImplementationOnce(answer)
    fireEvent.click(button())
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("That didn't save"))
    expect(button()).toHaveAttribute("aria-pressed", "false")
    expect(button()).toHaveTextContent("Like 12")
  })

  it("is a link to Join for someone signed out", async () => {
    await load({ signedIn: false })
    expect(screen.getByRole("link", { name: "Like 12" })).toHaveAttribute(
      "href",
      "/join?article=an-article",
    )
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("sends a reader whose session ended to Join", async () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign })
    await load()
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 401 }))
    fireEvent.click(button())
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/join?article=an-article"))
    expect(screen.getByRole("link", { name: /^Like/ })).toHaveTextContent("Like 12")
  })

  it("keeps a tap made before the likes loaded", async () => {
    let answer!: (response: Response) => void
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    render(<LikeButton articleId={10} slug="an-article" />)
    await act(async () => scrollNear())

    fetchMock.mockResolvedValueOnce(likes({ liked: true, count: 13 }))
    fireEvent.click(button())
    await waitFor(() => expect(button()).toHaveTextContent("Like 13"))
    await act(async () => answer(likes()))
    expect(button()).toHaveAttribute("aria-pressed", "true")
  })
})
