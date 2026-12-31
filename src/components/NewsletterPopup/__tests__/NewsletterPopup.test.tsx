import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ pathname: "/articles/a-story" }))
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }))
const sendGAEvent = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }))
const switches = vi.hoisted(() => ({ popup: true, sso: true, comments: true }))
vi.mock("@/data/siteName", () => ({ getSiteName: async () => "The Daily Pragmatist" }))
vi.mock("@/globals/SiteSettings/isExperimentEnabled", () => ({
  isExperimentEnabled: async (name: string) => name === "newsletterPopup" && switches.popup,
}))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: "sso" | "comments") => switches[name],
}))

import { NewsletterPopup } from ".."
import { isAnswered, POPUP_KEY } from "../memory"
import { NewsletterPopupTrigger } from "../Trigger"
import { DELAY_MS } from "../timing"

const setReferrer = (value: string) =>
  Object.defineProperty(document, "referrer", { value, configurable: true })

/** Reads the page for long enough, and far enough, to be asked. */
async function read() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(DELAY_MS)
    Object.defineProperty(window, "scrollY", { value: 5000, configurable: true })
    window.dispatchEvent(new Event("scroll"))
    await vi.dynamicImportSettled()
  })
  // The dialog takes focus a frame after it opens.
  await act(() => vi.advanceTimersByTimeAsync(100))
}

const popup = () => screen.queryByRole("dialog", { name: "Get The Daily Pragmatist daily" })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  localStorage.clear()
  nav.pathname = "/articles/a-story"
  setReferrer("")
  sendGAEvent.mockReset()
  Object.assign(switches, { popup: true, sso: true, comments: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("NewsletterPopup", () => {
  it("renders nothing while its experiment is off", async () => {
    switches.popup = false
    expect(await NewsletterPopup()).toBeNull()
  })

  it("names the site as Settings does", async () => {
    const { props } = (await NewsletterPopup()) as React.ReactElement<{ siteName: string }>
    expect(props.siteName).toBe("The Daily Pragmatist")
  })

  it("offers signing in only where readers can make accounts", async () => {
    const props = async () =>
      ((await NewsletterPopup()) as React.ReactElement<{ accounts: boolean }>).props
    expect((await props()).accounts).toBe(true)
    switches.comments = false
    expect((await props()).accounts).toBe(false)
  })
})

describe("NewsletterPopupTrigger", () => {
  it("asks once the reader is reading, and No thanks puts it away for a while", async () => {
    render(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    expect(popup()).not.toBeInTheDocument()
    await read()

    expect(popup()).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/join")
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }))

    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered()).toBe(true)
    expect(sendGAEvent.mock.calls.map(([, , { outcome }]) => outcome)).toEqual([
      "shown",
      "dismissed",
    ])
  })

  it("closes on Escape but not on a click outside it", async () => {
    render(<NewsletterPopupTrigger accounts={false} siteName="The Daily Pragmatist" />)
    await read()
    const backdrop = document.querySelector('[data-slot="sheet-overlay"]')!
    fireEvent.pointerDown(backdrop)
    fireEvent.click(backdrop)
    expect(popup()).toBeInTheDocument()
    expect(isAnswered()).toBe(false)

    fireEvent.keyDown(popup()!, { key: "Escape" })
    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered()).toBe(true)
  })

  it("never asks a subscriber again", async () => {
    render(<NewsletterPopupTrigger accounts={false} siteName="The Daily Pragmatist" />)
    await read()
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "I already get it" }))
    expect(localStorage.getItem(POPUP_KEY)).toBe("subscribed")
  })

  it("subscribes, and Keep reading doesn't turn that into a dismissal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true })),
    )
    render(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    await read()
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "reader@example.com" },
    })
    fireEvent.submit(document.querySelector("form")!)

    const keepReading = await screen.findByRole("button", { name: "Keep reading" })
    await waitFor(() => expect(keepReading).toHaveFocus())
    expect(screen.getByRole("status")).toHaveTextContent("Check your inbox")
    fireEvent.click(keepReading)
    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(localStorage.getItem(POPUP_KEY)).toBe("subscribed")
  })

  it("waits for a search visitor's second page", async () => {
    setReferrer("https://www.google.com/")
    const { rerender } = render(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    await read()
    expect(popup()).not.toBeInTheDocument()

    nav.pathname = "/articles/another"
    rerender(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    await read()
    expect(popup()).toBeInTheDocument()
  })

  it("closes, unanswered, when the reader follows its sign-in link", async () => {
    const { rerender } = render(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    await read()
    nav.pathname = "/join"
    rerender(<NewsletterPopupTrigger accounts siteName="The Daily Pragmatist" />)
    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered()).toBe(false)
  })
})
