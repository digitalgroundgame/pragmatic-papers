import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OPEN_CARD_BACKGROUNDS } from "@/collections/Users/cardBackground"
import type { MyCard } from "@/endpoints/readerCard"
import type { HeldAchievement, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { Account } from ".."
import type { CardPieces, PublishedPiece } from "../cardPieces"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const member: AccountSummary = {
  name: "Ada",
  email: "ada@example.com",
  image: null,
  joinedAt: null,
  role: null,
  settings: { cardBackground: null },
  choices: { cardBackground: OPEN_CARD_BACKGROUNDS },
  managedInAdmin: false,
}
const piece = (
  kind: PublishedPiece["kind"],
  name: string,
  more: Partial<PublishedPiece> = {},
): PublishedPiece => ({
  kind,
  name,
  image: { src: `/${name}.webp`, width: 100, height: 100 },
  ...more,
})
const seal = (name: string) => piece("mark", name, { finish: "foil", size: 100 })
const pieces: CardPieces = {
  "felt-paper": piece("paper", "Felt", { tone: "dark" }),
  "linen-paper": piece("paper", "Linen", { tone: "light" }),
  "brass-trim": piece("trim", "Brass"),
  "sun-seal": seal("Sun"),
  "moon-seal": seal("Moon"),
  "star-seal": seal("Star"),
  "comet-seal": seal("Comet"),
  "owl-seal": seal("Owl"),
  "read-stamp": piece("mark", "Read", { finish: "ink", ink: "blue", size: 100 }),
}
const noCard: MyCard = { design: null, pieces: {} }
const linen: MyCard = {
  design: { paper: "linen-paper", marks: ["sun-seal", "read-stamp"], inks: {} },
  pieces,
}

const reading: MyReading = {
  articlesRead: 14,
  volumesRead: 2,
  daysVisited: 23,
  currentStreak: 4,
  longestStreak: 9,
  volumes: [],
  next: null,
  recent: [],
}
const held = (key: string, label: string): HeldAchievement => ({
  key,
  label,
  description: "",
  starter: null,
  badge: null,
  earnedAt: null,
})

const requests: { method: string; url: string; body: unknown }[] = []

/** Signed in, with what the card's own requests answer. */
function serve(answers: {
  mine?: () => Response
  pieces?: () => Response
  save?: () => Response
  account?: Partial<AccountSummary>
  reading?: Partial<MyReading>
}) {
  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    if (url.includes("/card/")) {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      requests.push({ method, url, body })
      if (url.endsWith("/pieces")) return answers.pieces?.() ?? Response.json(pieces)
      if (method === "GET") return answers.mine?.() ?? Response.json(noCard)
      return (
        answers.save?.() ?? Response.json(method === "DELETE" ? noCard : { design: body, pieces })
      )
    }
    if (url.endsWith("/reading/mine") && answers.reading) {
      return Response.json({ ...reading, ...answers.reading })
    }
    if (url.endsWith("/achievements/mine")) {
      return Response.json({ achievements: [held("1", "Early"), held("2", "Verified")] })
    }
    return url.endsWith("/account")
      ? Response.json({ ...member, ...answers.account })
      : Response.json({}, { status: 404 })
  })
}

const card = () => screen.findByRole("region", { name: "Your card" })
const paper = async () => (await card()).querySelector("[data-paper]")?.getAttribute("data-paper")
const marks = async () =>
  [...(await card()).querySelectorAll("[data-mark]")].map((mark) => mark.getAttribute("data-mark"))
const open = async (part?: string) => {
  fireEvent.click(await screen.findByRole("tab", { name: "Design" }))
  if (part) fireEvent.click(await screen.findByRole("tab", { name: part }))
}
const button = (name: string) => screen.getByRole("button", { name })

beforeEach(() => {
  requests.length = 0
})
afterEach(() => vi.unstubAllGlobals())

describe("designing a card", () => {
  it("isn't offered, or asked about, unless it's switched on", async () => {
    serve({})
    render(<Account />)
    await card()
    expect(screen.queryByRole("tab", { name: "Design" })).not.toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it("isn't offered when the reader's card doesn't load", async () => {
    serve({ mine: () => Response.json({}, { status: 404 }) })
    render(<Account designer />)
    await card()
    expect(screen.queryByRole("tab", { name: "Design" })).not.toBeInTheDocument()
  })

  it("shows a change on the card at once, and keeps it once it's saved", async () => {
    serve({})
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("radio", { name: "Linen" }))
    expect(await paper()).toBe("linen-paper")

    await open("Edge")
    fireEvent.click(screen.getByRole("radio", { name: "Brass" }))
    expect((await card()).querySelector("[data-trim]")).toHaveAttribute("data-trim", "brass-trim")

    // What isn't saved shows only while they're designing.
    fireEvent.click(screen.getByRole("tab", { name: "Reading" }))
    expect(await paper()).toBeUndefined()
    await open()
    expect(await paper()).toBe("linen-paper")

    fireEvent.click(button("Save card"))
    expect(await screen.findByText("Saved.")).toBeInTheDocument()
    expect(requests.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/card/mine",
      body: { paper: "linen-paper", trim: "brass-trim" },
    })
    fireEvent.click(screen.getByRole("tab", { name: "Reading" }))
    expect(await paper()).toBe("linen-paper")
  })

  it("starts on the first paper when a reader picks something else first", async () => {
    serve({})
    render(<Account designer />)
    await open("Edge")
    fireEvent.click(screen.getByRole("radio", { name: "Brass" }))
    expect(await paper()).toBe("felt-paper")
    fireEvent.click(screen.getByRole("radio", { name: "None" }))
    expect((await card()).querySelector("[data-trim]")).toBeNull()
  })

  it("offers only the parts there are pieces for", async () => {
    serve({})
    render(<Account designer />)
    await open()
    await screen.findByRole("tab", { name: "Edge" })
    expect(screen.queryByRole("tab", { name: "Corners" })).not.toBeInTheDocument()
  })

  it("puts marks on, in order, until the card is full", async () => {
    serve({})
    render(<Account designer />)
    await open("Marks")
    const names = ["Sun", "Moon", "Star", "Comet", "Owl"]
    const box = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name })
    const put: string[] = []
    for (const name of names) {
      if (box(name).disabled) break
      fireEvent.click(box(name))
      put.push(name)
    }
    const list = () =>
      within(screen.getByRole("list", { name: "Marks on your card" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    expect(put.length).toBeGreaterThan(1)
    expect(put.length).toBeLessThan(names.length)
    expect(list()).toEqual(put.map((name, index) => `${index + 1}. ${name}`))
    expect(box("Owl")).toBeDisabled()

    fireEvent.click(button("Move Moon up"))
    expect(list().slice(0, 2)).toEqual(["1. Moon", "2. Sun"])
    fireEvent.click(button("Take Moon off"))
    fireEvent.click(box("Sun"))
    expect(list().at(-1)).toMatch(/Empty/)
    expect(await marks()).not.toContain("sun-seal")
    expect(box("Owl")).toBeEnabled()
  })

  it("strikes a stamp in another ink, and undoes it", async () => {
    serve({ mine: () => Response.json(linen) })
    render(<Account designer />)
    await open("Marks")
    const struck = async () =>
      (await card()).querySelector("[data-mark=read-stamp]")?.getAttribute("data-ink")
    expect(await struck()).toBe("blue")
    const inks = within(screen.getByRole("group", { name: "Ink for Read" }))
    fireEvent.click(inks.getByRole("radio", { name: "Red" }))
    expect(await struck()).toBe("red")
    fireEvent.click(button("Undo changes"))
    expect(await struck()).toBe("blue")
  })

  it("goes back to a background, whose picker is away until then", async () => {
    serve({ mine: () => Response.json(linen) })
    render(<Account designer />)
    fireEvent.click(await screen.findByRole("tab", { name: "Settings" }))
    expect(screen.queryByRole("group", { name: "Card background" })).not.toBeInTheDocument()
    await open()
    fireEvent.click(button("Use a background instead"))
    expect(await screen.findByText(/back to its background/)).toBeInTheDocument()
    expect(requests.at(-1)).toMatchObject({ method: "DELETE" })
    expect(await paper()).toBeUndefined()
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }))
    expect(screen.getByRole("group", { name: "Card background" })).toBeInTheDocument()
  })

  it.each([
    [
      "what the site says",
      () => Response.json({ message: "Pick another." }, { status: 400 }),
      "Pick another.",
    ],
    ["to try again", () => new Response("", { status: 500 }), "Your card didn't save. Try again."],
  ])("keeps the changes when they don't save, and tells the reader %s", async (_, save, said) => {
    serve({ save })
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("radio", { name: "Felt" }))
    fireEvent.click(button("Save card"))
    expect(await screen.findByRole("alert")).toHaveTextContent(said)
    expect(await paper()).toBe("felt-paper")
    fireEvent.click(screen.getByRole("radio", { name: "Linen" }))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("changes a part of the card clicked on, in a popup", async () => {
    serve({})
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Change the paper" }))
    // The tag on the name's box, which stops where the next mark goes.
    expect(
      screen.getByText("Paper", { selector: "[aria-hidden] > span" }).parentElement,
    ).toHaveStyle({ "--name-end": "144px" })
    const papers = within(await screen.findByRole("dialog", { name: "Paper" }))
    fireEvent.click(papers.getByRole("radio", { name: "Linen" }))
    expect(await paper()).toBe("linen-paper")
    // There are no corners to pick, so nothing to click for them.
    expect(button("Change the edge")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Change the corners" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("tab", { name: "Reading" }))
    expect(screen.queryByRole("button", { name: "Change the paper" })).not.toBeInTheDocument()
    expect(
      screen.queryByText("Paper", { selector: "[aria-hidden] > span" }),
    ).not.toBeInTheDocument()
  })

  it("puts a mark on by its spot, swaps it, inks it and takes it off", async () => {
    serve({})
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Add a mark" }))
    const popup = within(await screen.findByRole("dialog"))
    fireEvent.click(popup.getByRole("radio", { name: "Sun" }))
    expect(await marks()).toEqual(["sun-seal"])
    fireEvent.click(popup.getByRole("radio", { name: "Read" }))
    expect(await marks()).toEqual(["read-stamp"])
    fireEvent.click(popup.getByRole("radio", { name: "Red" }))
    expect((await card()).querySelector("[data-ink]")).toHaveAttribute("data-ink", "red")
    fireEvent.click(popup.getByRole("radio", { name: "None" }))
    expect(await marks()).toEqual([])
  })

  it("changes the mark that's clicked, and offers none that's already on the card", async () => {
    serve({ mine: () => Response.json(linen) })
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Change Read" }))
    const popup = within(await screen.findByRole("dialog", { name: "Change Read" }))
    expect(popup.queryByRole("radio", { name: "Sun" })).not.toBeInTheDocument()
    fireEvent.click(popup.getByRole("radio", { name: "Moon" }))
    expect((await marks()).sort()).toEqual(["moon-seal", "sun-seal"])
    fireEvent.click(await screen.findByRole("button", { name: "Add a mark" }))
    const added = within(await screen.findByRole("dialog", { name: "Add a mark" }))
    fireEvent.click(added.getByRole("radio", { name: "Star" }))
    expect(await marks()).toHaveLength(3)
  })

  it("puts a mark's box where the mark is, clear of the perforated line's", async () => {
    const design = {
      paper: "linen-paper",
      perforation: "dotted-line",
      marks: ["sun-seal", "read-stamp", "moon-seal"],
    }
    const all = { ...pieces, "dotted-line": piece("perforation", "Dotted") }
    serve({
      mine: () => Response.json({ design, pieces: all }),
      pieces: () => Response.json(all),
    })
    render(<Account designer />)
    await open()
    await screen.findByRole("button", { name: "Change Sun" })
    const place = (element: Element) =>
      [...element.classList].filter((name) =>
        /^(max-)?(\w+:)?-?(top|right|bottom|hidden)/.test(name),
      )
    for (const [key, name] of [
      ["sun-seal", "Sun"],
      ["read-stamp", "Read"],
      ["moon-seal", "Moon"],
    ]) {
      const mark = (await card()).querySelector(`[data-mark="${key}"]`)!
      expect(place(mark).length).toBeGreaterThan(1)
      expect(place(button(`Change ${name}`))).toEqual(place(mark))
    }
    const { style } = button("Change the perforation")
    // The first is half as big on a phone, 24px from the edge. The one below is 32px from it.
    expect(style.getPropertyValue("--line-end")).toBe("82px")
    expect(style.getPropertyValue("--line-end-wide")).toBe("140px")
  })

  it("changes the role from the card, for someone with several, and says when it didn't save", async () => {
    const editor = {
      role: "Editor",
      settings: { cardBackground: null, cardRole: null },
      choices: { ...member.choices, cardRole: ["editor", "writer"] },
    }
    serve({ account: editor })
    render(<Account designer />)
    await open()
    const answer = globalThis.fetch
    let saves = true
    const patches: unknown[] = []
    vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
      if (init?.method !== "PATCH") return answer(input as string, init)
      patches.push(JSON.parse(String(init.body)))
      return saves
        ? Response.json({
            ...member,
            ...editor,
            role: "Staff writer",
            settings: { ...editor.settings, cardRole: "writer" },
          })
        : Response.json({}, { status: 500 })
    })
    const pick = async (role: string) => {
      const box = await screen.findByRole("button", { name: "Change the role" })
      await vi.waitFor(() => expect(box).toBeEnabled())
      fireEvent.click(box)
      fireEvent.click(await screen.findByRole("menuitemradio", { name: role }))
    }
    await pick("Staff writer")
    expect(await card()).toHaveTextContent("Staff writer")
    expect(patches).toEqual([{ cardRole: "writer" }])
    expect(screen.queryByRole("button", { name: "Save card" })).not.toBeInTheDocument()

    saves = false
    await pick("Editor")
    expect(await screen.findByRole("alert")).toHaveTextContent("Your role didn't save")
    expect(await card()).toHaveTextContent("Staff writer")
  })

  it("has no box for the role of someone with one", async () => {
    serve({})
    render(<Account designer />)
    await open()
    await screen.findByRole("button", { name: "Change the paper" })
    expect(screen.queryByRole("button", { name: "Change the role" })).not.toBeInTheDocument()
  })

  it("swaps a total for another, or for one that's on the card already", async () => {
    serve({ reading: {} })
    render(<Account designer />)
    await open()
    const totals = async () =>
      [...(await card()).querySelectorAll("dl dt")].map((label) => label.textContent)
    fireEvent.click(await screen.findByRole("button", { name: "Change Days visited" }))
    const popup = within(await screen.findByRole("dialog"))
    fireEvent.click(popup.getByRole("radio", { name: "Longest streak" }))
    expect(await totals()).toEqual(["articles read", "volumes read", "longest streak"])
    fireEvent.click(popup.getByRole("radio", { name: "Articles read" }))
    expect(await totals()).toEqual(["longest streak", "volumes read", "articles read"])
    fireEvent.click(button("Save card"))
    expect(await screen.findByText("Saved.")).toBeInTheDocument()
    expect(requests.at(-1)?.body).toMatchObject({ stats: ["longest", "volumes", "articles"] })
  })

  it("offers only the totals the site counts", async () => {
    serve({ reading: { volumesRead: null } })
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Change Articles read" }))
    const popup = within(await screen.findByRole("dialog"))
    expect(popup.getAllByRole("radio")).toHaveLength(4)
    expect(popup.queryByRole("radio", { name: "Volumes read" })).not.toBeInTheDocument()
  })

  it("leaves pins off the front, but never the last one, and keeps them on the back", async () => {
    serve({})
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Change the pins" }))
    const popup = within(await screen.findByRole("dialog", { name: "Pins" }))
    fireEvent.click(popup.getByRole("checkbox", { name: "Early" }))
    expect(within(await card()).queryByText("Early")).not.toBeInTheDocument()
    expect(within(await card()).getByText("Verified")).toBeInTheDocument()
    expect(popup.getByRole("checkbox", { name: "Verified" })).toBeDisabled()
    expect(screen.getAllByText("Early").length).toBeGreaterThan(1)
    fireEvent.click(popup.getByRole("checkbox", { name: "Early" }))
    expect(within(await card()).getByText("Early")).toBeInTheDocument()
  })

  it.each([
    ["a picture", "/ada.webp", "Your picture"],
    ["none", null, "Slate"],
  ])("puts initials on a color for a reader with %s, and back", async (_, image, first) => {
    serve({ account: { image } })
    render(<Account designer />)
    await open()
    fireEvent.click(await screen.findByRole("button", { name: "Change the photo" }))
    const popup = within(await screen.findByRole("dialog", { name: "Photo" }))
    expect(popup.getByRole("radio", { name: first })).toBeChecked()
    fireEvent.click(popup.getByRole("radio", { name: "Green" }))
    expect((await card()).querySelector("[data-slot=avatar-fallback]")).toHaveStyle({
      backgroundColor: "#1a412e",
    })
    fireEvent.click(popup.getByRole("radio", { name: first }))
    expect((await card()).querySelector("[data-slot=avatar-fallback]")).toHaveStyle({
      backgroundColor: "#3a4148",
    })
  })

  it("says so when there's nothing to pick from, or it didn't load", async () => {
    serve({ pieces: () => Response.json({}) })
    const { unmount } = render(<Account designer />)
    await open()
    expect(await screen.findByText(/nothing to pick from yet/)).toBeInTheDocument()
    unmount()
    serve({ pieces: () => Response.json({}, { status: 500 }) })
    render(<Account designer />)
    await open()
    expect(await screen.findByText(/couldn't load/)).toBeInTheDocument()
  })
})
