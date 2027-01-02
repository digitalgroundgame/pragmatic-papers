import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const sendGAEvent = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }))
const switches = vi.hoisted(() => ({ campaigns: true, cardDesigner: true }))
vi.mock("@/globals/SiteSettings/isExperimentEnabled", () => ({
  isExperimentEnabled: async (name: keyof typeof switches) => switches[name],
}))
const getCampaigns = vi.hoisted(() => vi.fn())
vi.mock("@/data/campaigns", () => ({ getCampaigns }))
vi.mock("@/data/siteName", () => ({ getSiteName: async () => "The Daily Pragmatist" }))

import { isDone, rememberClosed } from "@/components/CampaignPopup/memory"
import { rememberDismissed, rememberSubscribed } from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"
import { ownCard } from "@/stories/fixtures/ownCard"

import { CampaignBlock } from "../Component"

const newsletter: RunningCampaign = {
  id: 1,
  shows: "newsletter",
  audience: "signedOut",
  sections: [],
  delaySeconds: 5,
  cooldownDays: 30,
}
const message: RunningCampaign = {
  ...newsletter,
  id: 2,
  shows: "message",
  audience: "everyone",
  message: {
    heading: "Take the survey",
    text: "It closes on Friday.",
    button: { label: "Start", href: "#survey", newTab: false },
  },
}
const card: RunningCampaign = {
  ...message,
  id: 3,
  shows: "card",
  audience: "signedIn",
  message: {
    heading: "Make your card yours",
    button: { label: "Design your card", href: "#card", newTab: false },
  },
}

async function renderBlock(...campaigns: RunningCampaign[]) {
  getCampaigns.mockResolvedValue(campaigns)
  const view = render(await CampaignBlock())
  await act(async () => vi.dynamicImportSettled())
  return view
}

const signIn = () => {
  document.cookie = "pp-signed-in=1; path=/"
}
const answers = (design: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/account") return Response.json({ ...ownCard.account, image: null })
      if (url === "/api/card/mine") return Response.json({ design, pieces: {} })
      return new Response(null, { status: 404 })
    }),
  )

beforeEach(() => {
  localStorage.clear()
  sendGAEvent.mockReset()
  Object.assign(switches, { campaigns: true, cardDesigner: true })
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    },
  )
})

afterEach(() => {
  document.cookie = "pp-signed-in=; path=/; max-age=0"
  vi.unstubAllGlobals()
})

describe("CampaignBlock", () => {
  it("renders nothing while Campaigns is off or none is running", async () => {
    getCampaigns.mockResolvedValue([])
    expect(await CampaignBlock()).toBeNull()
    switches.campaigns = false
    getCampaigns.mockResolvedValue([message])
    expect(await CampaignBlock()).toBeNull()
  })

  it("shows the first campaign that's for the reader", async () => {
    await renderBlock(card, newsletter, message)
    expect(screen.getByRole("region", { name: "Get The Daily Pragmatist daily" })).toBeVisible()
    expect(screen.getByLabelText("Email address")).toBeInTheDocument()
    expect(screen.queryByText("Take the survey")).not.toBeInTheDocument()
    expect(document.body).toHaveFocus()
  })

  it("holds the signed-out reader's space until the browser knows who's here", async () => {
    getCampaigns.mockResolvedValue([card, message])
    const { container } = render(await CampaignBlock())
    const boxes = () => [...container.children]
    expect(container).toHaveTextContent("Take the survey")
    const held = boxes()
    for (const box of held) expect(box).toHaveClass("invisible")
    await waitFor(() => expect(container.firstElementChild).not.toHaveClass("invisible"))
    // Wrapped, the separator would be a last child, which hides it, and the space too short.
    expect(boxes()).toHaveLength(held.length)
    for (const box of boxes()) expect(box).not.toHaveClass("invisible")
  })

  it("stays after its popup is closed, and goes once the reader follows its button", async () => {
    rememberClosed(2)
    const { unmount } = await renderBlock(message)
    fireEvent.click(screen.getByRole("link", { name: "Start" }))
    expect(isDone(2)).toBe(true)
    expect(sendGAEvent).toHaveBeenCalledWith("event", "campaign_block", {
      campaign: "Take the survey",
      outcome: "clicked",
    })
    unmount()
    const { container } = await renderBlock(message)
    expect(container).toBeEmptyDOMElement()
  })

  it("asks a reader who closed the newsletter's popup to subscribe, but not a subscriber", async () => {
    rememberDismissed()
    const { unmount } = await renderBlock(newsletter)
    expect(screen.getByLabelText("Email address")).toBeInTheDocument()
    unmount()
    rememberSubscribed()
    const { container } = await renderBlock(newsletter)
    expect(container).toBeEmptyDOMElement()
  })

  it("says so when the reader subscribes, and counts it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true })),
    )
    await renderBlock(newsletter)
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "reader@example.com" },
    })
    fireEvent.submit(document.querySelector("form")!)
    expect(await screen.findByRole("status")).toHaveTextContent("Check your inbox")
    expect(screen.queryByRole("button", { name: "I already get it" })).not.toBeInTheDocument()
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "campaign_block",
      expect.objectContaining({ outcome: "subscribed" }),
    )
  })

  it("moves on to the next campaign for a reader who already gets the newsletter", async () => {
    const { unmount } = await renderBlock(newsletter, message)
    fireEvent.click(screen.getByRole("button", { name: "I already get it" }))
    expect(await screen.findByRole("heading", { name: "Take the survey" })).toHaveFocus()
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument()
    expect(sendGAEvent).toHaveBeenCalledWith(
      "event",
      "campaign_block",
      expect.objectContaining({ outcome: "already_subscribed" }),
    )
    unmount()
    const { container } = await renderBlock(newsletter)
    expect(container).toBeEmptyDOMElement()
  })

  it("goes when a reader who already gets the newsletter has nothing else to see", async () => {
    const { container } = await renderBlock(newsletter)
    fireEvent.click(screen.getByRole("button", { name: "I already get it" }))
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it("shows a signed-in reader their own card", async () => {
    signIn()
    answers(null)
    await renderBlock(card)
    expect(await screen.findByRole("link", { name: "Design your card" })).toBeVisible()
    expect((await screen.findAllByText("Morgan Reader"))[0]!.closest("[inert]")).not.toBeNull()
  })

  it("moves on to the next campaign for a reader who designed theirs", async () => {
    signIn()
    answers({ paper: "cream" })
    await renderBlock(card, message)
    expect(await screen.findByRole("link", { name: "Start" })).toBeVisible()
    expect(isDone(3)).toBe(true)
  })

  it("moves on when the card can't be read, to ask again another time", async () => {
    signIn()
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 500 })),
    )
    await renderBlock(card, message)
    expect(await screen.findByRole("link", { name: "Start" })).toBeVisible()
    expect(isDone(3)).toBe(false)
  })

  it("leaves the card's campaign out while readers can't design one", async () => {
    switches.cardDesigner = false
    getCampaigns.mockResolvedValue([card])
    expect(await CampaignBlock()).toBeNull()
  })
})
