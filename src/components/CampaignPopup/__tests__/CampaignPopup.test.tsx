import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ pathname: "/articles/a-story" }))
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }))
const sendGAEvent = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }))
const switches = vi.hoisted(() => ({
  popup: true,
  campaigns: false,
  cardDesigner: true,
  sso: true,
  comments: true,
}))
vi.mock("@/data/siteName", () => ({ getSiteName: async () => "The Daily Pragmatist" }))
vi.mock("@/globals/SiteSettings/isExperimentEnabled", () => ({
  isExperimentEnabled: async (name: string) =>
    name === "newsletterPopup" ? switches.popup : switches[name as "campaigns" | "cardDesigner"],
}))
const getCampaigns = vi.hoisted(() => vi.fn())
vi.mock("@/data/campaigns", () => ({ getCampaigns }))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: "sso" | "comments") => switches[name],
}))

import { isAnswered, POPUP_KEY } from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"
import { ownCard } from "@/stories/fixtures/ownCard"

import { CampaignPopup } from ".."
import { isPutAway } from "../memory"
import { CampaignPopupTrigger } from "../Trigger"

const DELAY_MS = 5_000

const newsletterCampaign: RunningCampaign = {
  id: 1,
  shows: "newsletter",
  audience: "signedOut",
  sections: ["home", "articles"],
  delaySeconds: 5,
  cooldownDays: 30,
}
const messageCampaign: RunningCampaign = {
  ...newsletterCampaign,
  id: 2,
  shows: "message",
  message: {
    heading: "Make your card yours",
    text: "Pick its paper.",
    button: { label: "Design your card", href: "#card", newTab: false },
  },
}

const cardCampaign: RunningCampaign = { ...messageCampaign, id: 3, shows: "card" }

const site = { accounts: true, siteName: "The Daily Pragmatist" }

const ONLY_NEWSLETTER = [newsletterCampaign]

function Popup({
  campaigns = ONLY_NEWSLETTER,
  accounts = true,
}: {
  campaigns?: RunningCampaign[]
  accounts?: boolean
}) {
  return <CampaignPopupTrigger campaigns={campaigns} newsletter={{ ...site, accounts }} />
}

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
  getCampaigns.mockReset()
  Object.assign(switches, {
    popup: true,
    campaigns: false,
    cardDesigner: true,
    sso: true,
    comments: true,
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("CampaignPopup", () => {
  type Props = React.ComponentProps<typeof CampaignPopupTrigger>
  const props = async () => ((await CampaignPopup()) as React.ReactElement<Props> | null)?.props

  it("renders nothing while both switches are off", async () => {
    switches.popup = false
    expect(await CampaignPopup()).toBeNull()
  })

  it("asks signed-out readers to subscribe while only Newsletter popup is on", async () => {
    expect((await props())?.campaigns).toEqual([
      expect.objectContaining({
        shows: "newsletter",
        audience: "signedOut",
        delaySeconds: 5,
        cooldownDays: 30,
      }),
    ])
    expect(getCampaigns).not.toHaveBeenCalled()
  })

  it("runs only what editors published while Campaigns is on", async () => {
    switches.campaigns = true
    getCampaigns.mockResolvedValue([messageCampaign])
    expect((await props())?.campaigns).toEqual([messageCampaign])
    getCampaigns.mockResolvedValue([])
    expect(await CampaignPopup()).toBeNull()
  })

  it("drops a campaign about the card while readers can't design one", async () => {
    switches.campaigns = true
    getCampaigns.mockResolvedValue([cardCampaign, messageCampaign])
    expect((await props())?.campaigns).toEqual([cardCampaign, messageCampaign])
    switches.cardDesigner = false
    expect((await props())?.campaigns).toEqual([messageCampaign])
  })

  it("leaves one that opens nowhere to Campaign blocks", async () => {
    switches.campaigns = true
    getCampaigns.mockResolvedValue([{ ...newsletterCampaign, sections: [] }, messageCampaign])
    expect((await props())?.campaigns).toEqual([messageCampaign])
  })

  it("names the site as Settings does", async () => {
    expect((await props())?.newsletter.siteName).toBe("The Daily Pragmatist")
  })

  it("offers signing in only where readers can make accounts", async () => {
    expect((await props())?.newsletter.accounts).toBe(true)
    switches.comments = false
    expect((await props())?.newsletter.accounts).toBe(false)
  })
})

describe("a newsletter campaign", () => {
  it("asks once the reader is reading, and No thanks puts it away for a while", async () => {
    render(<Popup />)
    expect(popup()).not.toBeInTheDocument()
    await read()

    expect(popup()).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/join")
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }))

    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered(30)).toBe(true)
    expect(sendGAEvent.mock.calls.map(([, , { outcome }]) => outcome)).toEqual([
      "shown",
      "dismissed",
    ])
  })

  it("closes on Escape but not on a click outside it", async () => {
    render(<Popup accounts={false} />)
    await read()
    const backdrop = document.querySelector('[data-slot="sheet-overlay"]')!
    fireEvent.pointerDown(backdrop)
    fireEvent.click(backdrop)
    expect(popup()).toBeInTheDocument()
    expect(isAnswered(30)).toBe(false)

    fireEvent.keyDown(popup()!, { key: "Escape" })
    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered(30)).toBe(true)
  })

  it("never asks a subscriber again", async () => {
    render(<Popup accounts={false} />)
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
    render(<Popup />)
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
    const { rerender } = render(<Popup />)
    await read()
    expect(popup()).not.toBeInTheDocument()

    nav.pathname = "/articles/another"
    rerender(<Popup />)
    await read()
    expect(popup()).toBeInTheDocument()
  })

  it("closes, unanswered, when the reader follows its sign-in link", async () => {
    const { rerender } = render(<Popup />)
    await read()
    nav.pathname = "/join"
    rerender(<Popup />)
    await waitFor(() => expect(popup()).not.toBeInTheDocument())
    expect(isAnswered(30)).toBe(false)
  })
})

describe("a message campaign", () => {
  const campaigns = [messageCampaign]
  const message = () => screen.queryByRole("dialog", { name: "Make your card yours" })
  const outcomes = () => sendGAEvent.mock.calls.map(([, event, { outcome }]) => [event, outcome])

  it("shows what the editor wrote, and No thanks puts it away for its cooldown", async () => {
    render(<Popup campaigns={campaigns} />)
    await read()
    expect(message()).toHaveAccessibleDescription("Pick its paper.")
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }))
    await waitFor(() => expect(message()).not.toBeInTheDocument())
    expect(isPutAway(2, 30, Date.now() + 29 * 864e5)).toBe(true)
    expect(isPutAway(2, 30, Date.now() + 31 * 864e5)).toBe(false)
    expect(outcomes()).toEqual([
      ["campaign_popup", "shown"],
      ["campaign_popup", "dismissed"],
    ])
  })

  it("never comes back once the reader follows its button", async () => {
    render(<Popup campaigns={campaigns} />)
    await read()
    const button = screen.getByRole("link", { name: "Design your card" })
    expect(button).toHaveAttribute("href", "#card")
    fireEvent.click(button)
    await waitFor(() => expect(message()).not.toBeInTheDocument())
    expect(isPutAway(2, 30, Date.now() + 3000 * 864e5)).toBe(true)
    expect(outcomes()).toContainEqual(["campaign_popup", "clicked"])
  })

  it("stays out of the sections its editor left out", async () => {
    nav.pathname = "/volumes/12"
    render(<Popup campaigns={campaigns} />)
    await read()
    expect(message()).not.toBeInTheDocument()
  })

  it("isn't followed by another on the next page", async () => {
    const both = [newsletterCampaign, messageCampaign]
    const { rerender } = render(<Popup campaigns={both} />)
    await read()
    expect(message()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }))
    await waitFor(() => expect(popup()).not.toBeInTheDocument())

    nav.pathname = "/articles/another"
    rerender(<Popup campaigns={both} />)
    await read()
    expect(message()).not.toBeInTheDocument()
  })
})

describe("a card campaign", () => {
  const answers = (card: Response) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/account") return Response.json({ ...ownCard.account, image: null })
        if (url === "/api/card/pieces") return Response.json(ownCard.pieces)
        return url === "/api/card/mine" ? card : new Response(null, { status: 404 })
      }),
    )
  const message = () => screen.queryByRole("dialog", { name: "Make your card yours" })

  it("shows the reader's own name on a card, as a picture that can't be used", async () => {
    answers(Response.json({ design: null, pieces: {} }))
    render(<Popup campaigns={[cardCampaign]} />)
    await read()
    await waitFor(() => expect(message()).toBeInTheDocument())
    expect(screen.getByRole("link", { name: "Design your card" })).toBeInTheDocument()
    const name = screen.getAllByText("Morgan Reader")[0]!
    expect(name.closest("[inert]")).toHaveAttribute("aria-hidden", "true")
    // Drawn from the published pieces, since the site's own are only the basics.
    expect(document.querySelectorAll("[data-mark]")).toHaveLength(3)
  })

  it("never asks a reader who has designed theirs, and lets another campaign open", async () => {
    answers(Response.json({ design: { paper: "cream" }, pieces: {} }))
    render(<Popup campaigns={[cardCampaign]} />)
    await read()
    await waitFor(() => expect(isPutAway(3, 30, Date.now() + 3000 * 864e5)).toBe(true))
    expect(message()).not.toBeInTheDocument()
    expect(isPutAway(2, 30)).toBe(false)
  })

  it("stays shut, to try again later, when the card can't be read", async () => {
    answers(new Response(null, { status: 401 }))
    render(<Popup campaigns={[cardCampaign]} />)
    await read()
    expect(message()).not.toBeInTheDocument()
    expect(isPutAway(3, 30)).toBe(false)
  })
})

describe("a newsletter campaign for everyone", () => {
  it("doesn't promise that signing in stops it", async () => {
    render(<Popup campaigns={[{ ...newsletterCampaign, audience: "everyone" }]} />)
    await read()
    expect(popup()).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument()
  })
})
