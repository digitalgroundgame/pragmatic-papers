import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommentsLink } from "../CommentsLink"

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => vi.stubGlobal("fetch", fetchMock))
afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const show = () => act(async () => void render(<CommentsLink articleId={10} />))

describe("CommentsLink", () => {
  it("shows a short count over the icon", async () => {
    fetchMock.mockResolvedValue(Response.json({ count: 1234 }))
    await show()
    expect(fetchMock).toHaveBeenCalledWith("/api/comments/count/10")
    const link = screen.getByRole("link", { name: "Comments 1.2K" })
    expect(link).toHaveAttribute("href", "#comments")
    expect(link).toHaveTextContent(/^1\.2K$/)
  })

  it.each([
    ["there are no comments", () => Promise.resolve(Response.json({ count: 0 }))],
    ["the server fails", () => Promise.resolve(Response.json({}, { status: 500 }))],
    ["the reader is offline", () => Promise.reject(new Error("offline"))],
  ])("shows no number when %s", async (_when, answer) => {
    fetchMock.mockImplementation(answer)
    await show()
    expect(screen.getByRole("link", { name: "Comments" })).toHaveTextContent(/^$/)
  })
})
