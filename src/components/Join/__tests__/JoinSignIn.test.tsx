import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { JoinSignIn } from "../JoinSignIn"

const fetchMock = vi.fn<typeof fetch>()
const signedOut = (providers: unknown) => Response.json({ providers }, { status: 401 })
const discord = [{ id: "discord", label: "Discord" }]

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", "/")
})

describe("JoinSignIn", () => {
  it("starts a sign-in that ends on the account page, and comes back here if it fails", async () => {
    fetchMock.mockResolvedValueOnce(signedOut(discord))
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 500 }))

    render(<JoinSignIn />)
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in didn't complete")
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]?.body))).toEqual({
      provider: "discord",
      requestSignUp: true,
      callbackURL: "/account",
      errorCallbackURL: "/join",
    })
  })

  it("brings someone who came to like an article back to it", async () => {
    window.history.replaceState(null, "", "/join?article=an-article")
    fetchMock.mockResolvedValueOnce(signedOut(discord))
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 500 }))

    render(<JoinSignIn />)
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }))

    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]?.body))).toMatchObject({
      callbackURL: "/articles/an-article#like",
      errorCallbackURL: "/join?article=an-article",
    })
  })

  it("links someone already signed in back to the article they came from", async () => {
    window.history.replaceState(null, "", "/join?article=an-article")
    fetchMock.mockResolvedValue(Response.json({ name: "Ada" }))

    render(<JoinSignIn />)
    expect(await screen.findByRole("link", { name: "Back to the article" })).toHaveAttribute(
      "href",
      "/articles/an-article#like",
    )
  })

  it("says why a provider sent the reader back", async () => {
    window.history.replaceState(null, "", "/join?error=signup_disabled")
    fetchMock.mockResolvedValue(signedOut(discord))

    render(<JoinSignIn />)
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "New accounts can't be made right now.",
    )
  })

  it("also links to the admin's sign-in form", async () => {
    fetchMock.mockResolvedValue(signedOut(discord))

    render(<JoinSignIn />)
    expect(await screen.findByRole("link", { name: "Continue with email" })).toHaveAttribute(
      "href",
      "/admin/login",
    )
  })

  it("links someone signed in to their account", async () => {
    fetchMock.mockResolvedValue(Response.json({ name: "Ada" }))

    render(<JoinSignIn />)
    expect(await screen.findByText("Ada")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to your account" })).toHaveAttribute(
      "href",
      "/account",
    )
    expect(screen.queryByRole("link", { name: "Continue with email" })).not.toBeInTheDocument()
  })

  it.each([
    ["no provider is configured", () => Promise.resolve(signedOut([]))],
    ["the server fails", () => Promise.resolve(Response.json({}, { status: 500 }))],
    ["the reader is offline", () => Promise.reject(new Error("offline"))],
  ])("says sign-in isn't available when %s", async (_when, answer) => {
    fetchMock.mockImplementation(answer)

    render(<JoinSignIn />)
    expect(await screen.findByText(/isn't available right now/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Continue with email" })).toBeInTheDocument()
  })
})
