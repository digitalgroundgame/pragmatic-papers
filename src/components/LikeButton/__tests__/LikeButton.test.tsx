import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { sendGAEvent } from "@next/third-parties/google"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Likes } from "@/plugins/likes"

import { LikeButton, LikesProvider } from ".."

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }))

const fetchMock = vi.fn<typeof fetch>()

const likes = (over: Partial<Likes> = {}) =>
  Response.json({ count: 12, liked: false, signedIn: true, ...over })

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.mocked(sendGAEvent).mockReset()
  vi.unstubAllGlobals()
})

const button = () => screen.getByRole("button", { name: /^Like/ })

const show = (children: React.ReactNode = <LikeButton />, enabled = true) =>
  render(
    <LikesProvider enabled={enabled} articleId={10} slug="an-article">
      {children}
    </LikesProvider>,
  )

/** Renders the button with the likes the server answers first. */
async function load(over?: Partial<Likes>, children?: React.ReactNode) {
  fetchMock.mockResolvedValueOnce(likes(over))
  await act(async () => void show(children))
}

describe("LikeButton", () => {
  it("shows the count and the reader's own like", async () => {
    await load({ liked: true })
    expect(fetchMock).toHaveBeenCalledWith("/api/likes/10", { credentials: "same-origin" })
    expect(button()).toHaveTextContent("Like 12")
    expect(button()).toHaveAttribute("aria-pressed", "true")
  })

  it("renders nothing, and asks nothing, where likes are off", () => {
    show(<LikeButton />, false)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows a short count over the icon", async () => {
    await load({ count: 1234 }, <LikeButton variant="icon" />)
    expect(screen.getByRole("button", { name: "Like 1.2K" })).toHaveTextContent(/^1\.2K$/)
  })

  it("shows the icon alone while the count is held back", async () => {
    await load({ count: null }, <LikeButton variant="icon" />)
    expect(screen.getByRole("button", { name: "Like" })).toHaveTextContent(/^$/)
  })

  it("keeps the article's two buttons in step, from one request", async () => {
    await load(
      {},
      <>
        <LikeButton variant="icon" />
        <LikeButton />
      </>,
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fetchMock.mockResolvedValueOnce(likes({ liked: true, count: 13 }))
    fireEvent.click(screen.getAllByRole("button")[0]!)
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Like 13", pressed: true })).toHaveLength(2),
    )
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
    show()

    fetchMock.mockResolvedValueOnce(likes({ liked: true, count: 13 }))
    fireEvent.click(button())
    await waitFor(() => expect(button()).toHaveTextContent("Like 13"))
    await act(async () => answer(likes()))
    expect(button()).toHaveAttribute("aria-pressed", "true")
  })
})
