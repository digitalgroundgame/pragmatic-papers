import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Newsletter } from "../Newsletter"

const email = "ada@example.com"
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(Response.json(body, { status }))

describe("Newsletter", () => {
  it("subscribes, then unsubscribes", async () => {
    answer({ email, status: "none" })
    render(<Newsletter />)
    answer({ email, status: "subscribed" })
    fireEvent.click(await screen.findByRole("button", { name: "Subscribe" }))

    const stop = await screen.findByRole("button", { name: "Unsubscribe" })
    expect(localStorage.getItem("pp:newsletter-popup")).toBe("subscribed")
    answer({ email, status: "none" })
    fireEvent.click(stop)
    expect(await screen.findByRole("button", { name: "Subscribe" })).toBeEnabled()
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["/api/newsletter/subscription", undefined],
      ["/api/newsletter/subscription", "POST"],
      ["/api/newsletter/subscription", "DELETE"],
    ])
  })

  it("keeps the subscription as it was, and says why, when a change fails", async () => {
    answer({ email, status: "subscribed" })
    render(<Newsletter />)
    answer({ message: "We couldn't reach the mailing list." }, 502)
    fireEvent.click(await screen.findByRole("button", { name: "Unsubscribe" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't reach the mailing list")

    fetchMock.mockRejectedValueOnce(new Error("offline"))
    fireEvent.click(screen.getByRole("button", { name: "Unsubscribe" }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("didn't work"))
    expect(screen.getByRole("button", { name: "Unsubscribe" })).toBeEnabled()
  })

  it.each([
    [{ email, status: "blocked" }, /unsubscribed from all our email/],
    [{ email: null, status: "none" }, /no email address yet/],
  ])("has no button when there's nothing to change: %j", async (body, text) => {
    answer(body)
    render(<Newsletter />)
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("says so when it can't load", async () => {
    answer({}, 502)
    render(<Newsletter />)
    expect(await screen.findByText("Your subscription couldn't load.")).toBeInTheDocument()
  })

  it("renders nothing on a site with no mailing list", async () => {
    answer({}, 404)
    const { container } = render(<Newsletter />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(container).toBeEmptyDOMElement()
  })
})
