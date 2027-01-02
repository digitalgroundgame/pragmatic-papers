import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BetaFeaturesProvider } from "@/components/BetaBadge"
import { CARD_BACKGROUNDS } from "@/collections/Users/cardBackground"
import type { HeldAchievement, MyReading, NextGoal } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { Account } from ".."

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const fetchMock = vi.fn<typeof fetch>()
const signedOut = () =>
  Response.json(
    { message: "Sign in first.", providers: [{ id: "discord", label: "Discord" }] },
    { status: 401 },
  )
const member: AccountSummary = {
  name: "Ada",
  email: "ada@example.com",
  image: null,
  joinedAt: "2026-10-31T23:30:00.000Z",
  role: null,
  settings: { cardBackground: null },
  choices: { cardBackground: CARD_BACKGROUNDS },
  managedInAdmin: false,
}
const reading: MyReading = {
  articlesRead: 12,
  volumesRead: 1,
  daysVisited: 30,
  currentStreak: 0,
  longestStreak: 1,
  volumes: [
    {
      title: "Volume 2: Memes",
      href: "/volumes/2",
      number: 2,
      articles: 6,
      read: 5,
      next: { title: "The Online Persona", href: "/articles/persona", image: null },
    },
    {
      title: "The Special",
      href: "/volumes/special",
      number: null,
      articles: 4,
      read: 1,
      next: null,
    },
  ],
  recent: [],
}
const verified: HeldAchievement = {
  key: "1",
  label: "Email verified",
  description: "Checked.",
  starter: "verified",
  badge: null,
  earnedAt: null,
}

const openSettings = async () =>
  fireEvent.click(await screen.findByRole("tab", { name: "Settings" }))
const card = () => screen.findByRole("region", { name: "Your card" })

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", "/")
})

const OPTIONAL = [
  "newsletter/subscription",
  "achievements/mine",
  "achievements/next",
  "reading/mine",
  "likes/mine",
  "card/mine",
].map((path) => `GET /api/${path}`)

/** Answers each request by its URL and method. */
function route(handlers: Record<string, () => Response | Promise<Response>>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? "GET"} ${String(input)}`
    const handler = handlers[key]
    // This site has no mailing list, achievements or likes, unless a test says so.
    if (!handler && OPTIONAL.includes(key)) return Response.json({}, { status: 404 })
    if (!handler) throw new Error(`unexpected ${key}`)
    return handler()
  })
}

describe("Account", () => {
  it("offers a sign-in that may make an account, to someone signed out", async () => {
    route({
      "GET /api/account": signedOut,
      "POST /api/auth/sign-in/social": () => Response.json({}, { status: 500 }),
    })

    render(<Account cards />)
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in didn't complete")
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]?.body))).toMatchObject({
      provider: "discord",
      requestSignUp: true,
      callbackURL: "/account",
    })
  })

  it("sends a member with no email address to the sign-ins, and nobody else", async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const providers = [{ id: "google", label: "Google", linked: false }]
    const routes = {
      "GET /api/auth-links": () => Response.json({ providers }),
      "GET /api/achievements/mine": () => Response.json({ achievements: [] }),
    }
    route({ ...routes, "GET /api/account": () => Response.json({ ...member, email: null }) })

    const { unmount } = render(<Account cards />)
    expect(await screen.findByText(/Verify your email to earn your first/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    const signIns = await screen.findByRole("region", { name: "Sign-ins" })
    await vi.waitFor(() => expect(signIns).toHaveFocus())
    expect(scrollIntoView).toHaveBeenCalled()
    unmount()

    route({ ...routes, "GET /api/account": () => Response.json(member) })
    render(<Account cards />)
    expect(await screen.findByText("The ones you earn go here.")).toBeInTheDocument()
    expect(screen.queryByText(/Verify your email/)).not.toBeInTheDocument()
  })

  it.each([true, false])("shows the newsletter, to staff too (%s)", async (managedInAdmin) => {
    route({
      "GET /api/account": () => Response.json({ ...member, managedInAdmin }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/newsletter/subscription": () =>
        Response.json({ email: member.email, status: "subscribed" }),
    })

    render(<Account cards />)
    await openSettings()
    expect(await screen.findByRole("switch", { name: "One article a day" })).toBeChecked()
  })

  it("gives staff the same card, and leaves deleting to the admin", async () => {
    const calls: string[] = []
    route({
      "GET /api/account": () =>
        Response.json({ ...member, role: "Editor", image: "/ada.webp", managedInAdmin: true }),
      "GET /api/auth-links": () =>
        Response.json({ providers: [{ id: "google", label: "Google", linked: true }] }),
      "POST /api/users/logout": () => {
        calls.push("logout")
        return Response.json({})
      },
    })

    render(<Account cards />)
    expect(await card()).toHaveTextContent("Editor")
    await openSettings()
    // They have a password, so their only provider can go.
    expect(await screen.findByRole("button", { name: "Disconnect Google" })).toBeEnabled()
    expect(screen.getByRole("link", { name: "Open the admin" })).toHaveAttribute(
      "href",
      "/admin/account",
    )
    expect(screen.queryByRole("button", { name: "Delete account" })).not.toBeInTheDocument()

    // A password login isn't the provider session's to end.
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }))
    await vi.waitFor(() => expect(calls).toEqual(["logout"]))
  })

  it("opens Settings for someone back from connecting a sign-in", async () => {
    window.history.replaceState(null, "", "/account?linked=google")
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
    })
    render(<Account cards />)
    expect(await screen.findByRole("tab", { name: "Settings" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("puts a flask on the card while accounts are a beta", async () => {
    route({ "GET /api/account": () => Response.json(member) })
    render(
      <BetaFeaturesProvider features={{ sso: "Accounts are in beta." }}>
        <Account cards />
      </BetaFeaturesProvider>,
    )
    expect(
      within(await card()).getByRole("button", { name: "Beta feature" }),
    ).toHaveAccessibleDescription("Accounts are in beta.")
  })

  it("changes the card's background at once, and back when it didn't save", async () => {
    let answer = () => Response.json({ ...member, settings: { cardBackground: "graph" } })
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => answer(),
    })
    const paper = async () =>
      (await card()).querySelector("[data-background]")?.getAttribute("data-background")

    render(<Account cards />)
    await openSettings()
    expect(await screen.findByRole("radio", { name: "Plain" })).toBeChecked()
    fireEvent.click(screen.getByRole("radio", { name: "Graph paper" }))
    expect(await paper()).toBe("graph")
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Graph paper" })).toBeEnabled())
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")
    expect(JSON.parse(String(patch![1]?.body))).toEqual({ cardBackground: "graph" })

    answer = () => Response.json({}, { status: 500 })
    fireEvent.click(screen.getByRole("radio", { name: "Ruled" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Your background didn't save")
    expect(await paper()).toBe("graph")
  })

  it("lets someone with several roles pick the one on their card", async () => {
    const several = {
      ...member,
      role: "Editor",
      settings: { cardRole: null },
      choices: { cardRole: ["editor", "writer", "narrator"] },
    }
    let answer = () =>
      Response.json({ ...several, role: "Narrator", settings: { cardRole: "narrator" } })
    route({
      "GET /api/account": () => Response.json(several),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => answer(),
    })

    render(<Account cards />)
    await openSettings()
    expect(await screen.findByRole("radio", { name: "Editor" })).toBeChecked()
    fireEvent.click(screen.getByRole("radio", { name: "Narrator" }))
    expect(await card()).toHaveTextContent("Narrator")
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Narrator" })).toBeEnabled())
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH")
    expect(JSON.parse(String(patch![1]?.body))).toEqual({ cardRole: "narrator" })

    answer = () => Response.json({}, { status: 500 })
    fireEvent.click(screen.getByRole("radio", { name: "Staff writer" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Your role didn't save")
    expect(await card()).toHaveTextContent("Narrator")
  })

  it("asks nobody with one role which to show", async () => {
    route({
      "GET /api/account": () =>
        Response.json({ ...member, role: "Editor", choices: { cardRole: [] } }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
    })
    render(<Account cards />)
    await openSettings()
    expect(screen.queryByRole("group", { name: "Role on your card" })).not.toBeInTheDocument()
  })

  it("renames a member", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => Response.json({ ...member, name: "Ada L." }),
    })

    render(<Account cards />)
    await openSettings()
    const name = await screen.findByRole("textbox", { name: "Display name" })
    fireEvent.change(name, { target: { value: "Ada L." } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Saved.")
    expect(await card()).toHaveTextContent("Ada L.")
  })

  it("shows why a name wasn't saved", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => Response.json({ message: "Too long." }, { status: 400 }),
    })

    render(<Account cards />)
    await openSettings()
    const name = await screen.findByRole("textbox", { name: "Display name" })
    fireEvent.change(name, { target: { value: "x".repeat(10) } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Too long.")
  })

  it("asks before deleting, and says when it didn't work", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "DELETE /api/account": () => Response.json({}, { status: 500 }),
    })

    render(<Account cards />)
    await openSettings()
    fireEvent.click(await screen.findByRole("button", { name: "Delete account" }))
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/account",
      expect.objectContaining({ method: "DELETE" }),
    )
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete my account" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("wasn't deleted")
  })

  it("signs out, and offers the ways back in", async () => {
    let answer = () => Response.json(member)
    route({
      "GET /api/account": () => answer(),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "POST /api/auth/sign-out": () => {
        answer = signedOut
        return Response.json({ success: true })
      },
    })

    render(<Account cards />)
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }))

    expect(await screen.findByText(/not signed in/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue with Discord" })).toBeEnabled()
  })

  it("doesn't blame a finished sign-out on an earlier failed connection", async () => {
    window.history.replaceState(null, "", "/account?error=unable_to_link_account")
    let answer = () => Response.json(member)
    route({
      "GET /api/account": () => answer(),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "POST /api/auth/sign-out": () => {
        answer = signedOut
        return Response.json({ success: true })
      },
    })

    render(<Account cards />)
    fireEvent.click(await screen.findByRole("button", { name: "Sign out" }))

    expect(await screen.findByText(/not signed in/)).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("disconnects a sign-in, refusing the last", async () => {
    let linked = [
      { id: "google", label: "Google", linked: true },
      { id: "discord", label: "Discord", linked: true },
    ]
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: linked }),
      "DELETE /api/auth-links/google": () => {
        linked = linked.map((p) => (p.id === "google" ? { ...p, linked: false } : p))
        return Response.json({ ok: true })
      },
    })

    render(<Account cards />)
    await openSettings()
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect Google" }))

    expect(await screen.findByRole("button", { name: "Connect Google" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "Disconnect Discord" })).toBeDisabled()
  })

  it("sends a connect to the provider, and says when it didn't start", async () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign })
    let answer = () => Response.json({ message: "No" }, { status: 400 })
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () =>
        Response.json({ providers: [{ id: "discord", label: "Discord", linked: false }] }),
      "POST /api/auth-links/discord?from=site": () => answer(),
    })

    render(<Account cards />)
    await openSettings()
    fireEvent.click(await screen.findByRole("button", { name: "Connect Discord" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.")

    answer = () => Response.json({ url: "https://discord.com/oauth2/authorize" })
    fireEvent.click(screen.getByRole("button", { name: "Connect Discord" }))
    await vi.waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://discord.com/oauth2/authorize"),
    )
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("shows why a disconnect was refused, or that it failed", async () => {
    let answer: () => Response = () =>
      Response.json({ message: "That's your last sign-in." }, { status: 400 })
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () =>
        Response.json({
          providers: [
            { id: "google", label: "Google", linked: true },
            { id: "discord", label: "Discord", linked: true },
          ],
        }),
      "DELETE /api/auth-links/google": () => answer(),
    })

    render(<Account cards />)
    await openSettings()
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That's your last sign-in.")

    answer = () => {
      throw new Error("offline")
    }
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.")
  })

  it("shows only what it can read", async () => {
    route({ "GET /api/account": () => Response.json(member) })

    render(<Account cards />)
    expect(await screen.findByText(/Nothing here yet/)).toBeInTheDocument()
    expect(await card()).toHaveTextContent("Since October 2026")
    expect(screen.queryByText("articles read")).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Achievements" })).not.toBeInTheDocument()

    await openSettings()
    expect(await screen.findByRole("button", { name: "Delete account" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Sign-ins" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Newsletter" })).not.toBeInTheDocument()
  })

  it("asks a member with no email to verify it, even with achievements off", async () => {
    route({ "GET /api/account": () => Response.json({ ...member, email: null }) })
    render(<Account cards />)
    expect(await screen.findByText(/Verify your email: connect Google/)).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Achievements" })).not.toBeInTheDocument()
  })

  it("names a member's achievements on their card, and says what they're for on its back", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/achievements/mine": () =>
        Response.json({
          achievements: [
            {
              ...verified,
              key: "2",
              label: "Early member",
              starter: "early-member",
              earnedAt: "2026-10-18T12:00:00.000Z",
            },
            verified,
          ],
        }),
    })

    render(<Account cards />)
    expect(await screen.findByRole("heading", { name: "Achievements" })).toBeInTheDocument()
    const items = within(await card()).getAllByRole("listitem")
    expect(items.map((item) => item.textContent)).toEqual(["Early member", "Email verified"])

    // Both sides are always there for the flip, so the one facing away can't be reached.
    expect(screen.queryByRole("region", { name: "Back of your card" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Flip to the back" }))
    const back = within(screen.getByRole("region", { name: "Back of your card" }))
    expect(screen.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Flip to the back" })).not.toBeInTheDocument()
    const [early, email] = back.getAllByRole("listitem")
    expect(early).toHaveTextContent("Earned October 18, 2026.")
    expect(email).toHaveTextContent(verified.description)
    expect(email).not.toHaveTextContent("Earned")
    expect(back.queryByText("Not signed yet")).not.toBeInTheDocument()

    const turnBack = back.getByRole("button", { name: "Flip to the front" })
    expect(turnBack).toHaveFocus()
    // The words are printed under the wear, which can take them; the icon stays over it.
    expect(turnBack.querySelector("svg")).toHaveClass("z-6")
    expect(within(turnBack).getByText("Flip")).not.toHaveClass("z-6")
    // A phone has room for the icon only.
    expect(within(turnBack).getByText("Flip")).toHaveClass("max-sm:hidden")
    fireEvent.click(turnBack)
    expect(screen.getByRole("button", { name: "Flip to the back" })).toHaveFocus()
  })

  it("adds up a member's reading, and lists the volumes under way", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/reading/mine": () => Response.json(reading),
    })

    render(<Account cards />)
    const heading = await screen.findByRole("heading", { name: "Keep reading" })
    expect(screen.getByText("articles read").nextElementSibling).toHaveTextContent("12")
    expect(screen.getByText("volume read").nextElementSibling).toHaveTextContent("1")
    expect(screen.getByText("days visited").nextElementSibling).toHaveTextContent("30")

    const [memes, special] = within(heading.parentElement!).getAllByRole("listitem")
    // The number is said once, not again in the title.
    expect(memes).toHaveTextContent("Volume 2Memes5 of 6 readNext: The Online Persona")
    expect(within(memes!).getByRole("link", { name: "The Online Persona" })).toHaveAttribute(
      "href",
      "/articles/persona",
    )
    expect(special).toHaveTextContent(/^The Special1 of 4 read$/)
    expect(screen.queryByRole("heading", { name: "Next up" })).not.toBeInTheDocument()
  })

  const goal = (rule: string, more: Partial<NextGoal> = {}): NextGoal => ({
    key: rule,
    rule,
    label: `Goal ${rule}`,
    how: `How to ${rule}`,
    starter: null,
    article: { title: `Article for ${rule}`, href: `/articles/${rule}`, image: null },
    volume: null,
    topic: null,
    progress: null,
    gives: null,
    ...more,
  })
  const showGoals = async (...goals: NextGoal[]) => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/reading/mine": () => Response.json(reading),
      "GET /api/achievements/next": () => Response.json({ goals }),
    })
    render(<Account cards />)
    return within((await screen.findByRole("heading", { name: "Next up" })).parentElement!)
  }

  it("leads with the closest achievement, and doesn't list its volume twice", async () => {
    const nextUp = await showGoals(
      goal("firstVolume", {
        volume: { title: "Volume 2: Memes", href: "/volumes/2", number: 2 },
        progress: { done: 5, total: 6 },
        gives: { name: "First edition stamp", image: "/cards/stamp-first-edition.webp" },
      }),
      goal("fiveTopics", { topic: "Economy", progress: { done: 2, total: 5 } }),
      goal("firstComment"),
    )
    expect(nextUp.getByRole("link", { name: "Read the last one" })).toHaveAttribute(
      "href",
      "/articles/firstVolume",
    )
    expect(nextUp.getByText("5 of 6 articles read in Volume 2")).toBeInTheDocument()
    expect(nextUp.getByText("Earns the First edition stamp")).toBeInTheDocument()
    const [topics, comment] = nextUp.getAllByRole("listitem")
    expect(topics).toHaveTextContent("2 of 5 topicsTry Economy: Article for fiveTopics")
    expect(within(comment!).getByRole("link")).toHaveAttribute(
      "href",
      "/articles/firstComment#comments",
    )

    const keepReading = screen.getByRole("heading", { name: "Keep reading" }).parentElement!
    expect(within(keepReading).getAllByRole("listitem")).toHaveLength(1)
  })

  it("asks what they've earned after what's next, which can award more", async () => {
    let answer: (response: Response) => void = () => undefined
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/reading/mine": () => Response.json(reading),
      "GET /api/achievements/next": () => new Promise<Response>((resolve) => (answer = resolve)),
      "GET /api/achievements/mine": () => Response.json({ achievements: [verified] }),
    })
    const asked = () => fetchMock.mock.calls.map(([url]) => String(url))

    render(<Account />)
    await vi.waitFor(() => expect(asked()).toContain("/api/achievements/next"))
    expect(asked()).not.toContain("/api/achievements/mine")
    answer(Response.json({ goals: [] }))
    expect(await screen.findByText(verified.description)).toBeInTheDocument()
  })

  it.each([
    [0, "Start Volume 2: Article for firstVolume"],
    [1, "Next in Volume 2: Article for firstVolume"],
  ])("says where a volume with %i read picks up", async (done, words) => {
    const volume = { title: "Volume 2: Memes", href: "/volumes/2", number: 2 }
    const nextUp = await showGoals(
      goal("firstArticle"),
      goal("firstVolume", { volume, progress: { done, total: 4 } }),
    )
    expect(nextUp.getByRole("listitem")).toHaveTextContent(words)
  })

  it.each([
    ["Read it", goal("firstArticle")],
    ["Listen to it", goal("firstListen")],
    ["Join in", goal("firstComment")],
    ["Start it", goal("firstVolume", { progress: { done: 0, total: 4 } })],
    ["Read the next one", goal("firstVolume", { progress: { done: 1, total: 4 } })],
    ["Read it", goal("fiveTopics")],
  ])("says %s on the top goal", async (name, top) => {
    const nextUp = await showGoals(top)
    expect(nextUp.getByRole("link", { name })).toBeInTheDocument()
  })

  it("lists the latest reads and likes, with their days", async () => {
    const at = (daysAgo: number) => {
      const day = new Date()
      day.setDate(day.getDate() - daysAgo)
      return day.toISOString()
    }
    const article = (title: string) => ({ title, href: `/articles/${title}`, image: null })
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/reading/mine": () =>
        Response.json({
          ...reading,
          recent: [
            { ...article("one"), readAt: at(0) },
            { ...article("two"), readAt: at(1) },
          ],
        }),
      "GET /api/likes/mine": () =>
        Response.json({
          articles: [{ ...article("three"), likedAt: "2020-06-15T12:00:00.000Z" }],
        }),
    })

    render(<Account cards />)
    const history = (await screen.findByRole("heading", { name: "History" })).parentElement!
    expect(within(history).getByText("Read today")).toBeInTheDocument()
    expect(within(history).getByText("Read yesterday")).toBeInTheDocument()
    expect(await screen.findByText("Liked June 15, 2020")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "three" })).toHaveAttribute("href", "/articles/three")
  })

  it("has no card while cards are switched off, and says the same in words", async () => {
    route({
      "GET /api/account": () =>
        Response.json({
          ...member,
          choices: { ...member.choices, cardRole: ["editor", "writer"] },
        }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/reading/mine": () => Response.json(reading),
      "GET /api/achievements/mine": () => Response.json({ achievements: [verified] }),
      "GET /api/achievements/next": () =>
        Response.json({ goals: [goal("firstListen", { starter: "listener" })] }),
    })

    render(<Account />)
    expect((await screen.findByText("Ada")).parentElement).toHaveTextContent(
      "Signed in as Ada (ada@example.com).",
    )
    expect(screen.getByRole("heading", { name: "Your account" })).not.toHaveClass("sr-only")
    expect((await screen.findByText("Articles read")).nextElementSibling).toHaveTextContent("12")
    // One section has both what they've earned and what's next, with the icons comments show.
    const section = (await screen.findByRole("heading", { name: "Achievements" })).parentElement!
    expect(within(section).getByText(verified.description)).toBeInTheDocument()
    expect(section.querySelector(".lucide-mail-check")).toBeInTheDocument()
    expect(within(section).getByRole("heading", { name: "Next up" })).toBeInTheDocument()
    expect(section.querySelector(".lucide-headphones")).toBeInTheDocument()
    expect(section.querySelector("img")).not.toBeInTheDocument()

    await openSettings()
    expect(await screen.findByRole("textbox", { name: "Display name" })).toBeInTheDocument()
    expect(screen.queryByText(/card/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("region", { name: /card/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("group", { name: /card/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("tab", { name: "Design" })).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => String(url)).join()).not.toContain("/card/")
  })

  it("sends a reader with no email to Settings from the plain page", async () => {
    Element.prototype.scrollIntoView = vi.fn()
    route({
      "GET /api/account": () => Response.json({ ...member, email: null }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/achievements/mine": () => Response.json({ achievements: [] }),
    })
    render(<Account />)
    expect(await screen.findByText(/to earn your first achievement/)).toBeInTheDocument()
    expect(screen.getByText("You haven't earned any yet.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Settings" }))
    expect(await screen.findByRole("textbox", { name: "Display name" })).toBeInTheDocument()
  })
})
