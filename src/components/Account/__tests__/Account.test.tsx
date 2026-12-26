import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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
const member = { name: "Ada", email: "ada@example.com", managedInAdmin: false }

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", "/")
})

/** Answers each request by its URL and method. */
function route(handlers: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? "GET"} ${String(input)}`
    // This site has no mailing list, unless a test says so.
    if (key === "GET /api/newsletter/subscription" && !handlers[key]) {
      return Response.json({}, { status: 404 })
    }
    const handler = handlers[key]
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

    render(<Account />)
    fireEvent.click(await screen.findByRole("button", { name: "Continue with Discord" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in didn't complete")
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]?.body))).toMatchObject({
      provider: "discord",
      requestSignUp: true,
      callbackURL: "/account",
    })
  })

  it("asks a member with no email address to verify one, and nobody else", async () => {
    route({
      "GET /api/account": () => Response.json({ ...member, email: null }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
    })

    const { unmount } = render(<Account />)
    const nudge = await screen.findByRole("region", { name: "Verify your email" })
    expect(nudge).toHaveTextContent("earn the Email verified achievement")
    expect(screen.getByRole("link", { name: "Connect an account" })).toHaveAttribute(
      "href",
      "#sign-ins",
    )
    unmount()

    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
    })
    render(<Account />)
    await screen.findByRole("textbox", { name: "Display name" })
    expect(screen.queryByRole("region", { name: "Verify your email" })).not.toBeInTheDocument()
  })

  it.each([true, false])("shows the newsletter, to staff too (%s)", async (managedInAdmin) => {
    route({
      "GET /api/account": () => Response.json({ ...member, managedInAdmin }),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/newsletter/subscription": () =>
        Response.json({ email: member.email, status: "subscribed" }),
    })

    render(<Account />)
    expect(await screen.findByRole("heading", { name: "Newsletter" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Unsubscribe" })).toBeEnabled()
  })

  it("renames a member", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => Response.json({ ...member, name: "Ada L." }),
    })

    render(<Account />)
    const name = await screen.findByRole("textbox", { name: "Display name" })
    fireEvent.change(name, { target: { value: "Ada L." } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Saved.")
    expect(screen.getByText("Ada L.", { selector: "span" })).toBeInTheDocument()
  })

  it("shows why a name wasn't saved", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "PATCH /api/account": () => Response.json({ message: "Too long." }, { status: 400 }),
    })

    render(<Account />)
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

    render(<Account />)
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

    render(<Account />)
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

    render(<Account />)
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

    render(<Account />)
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
      "POST /api/auth-links/discord": () => answer(),
    })

    render(<Account />)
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

    render(<Account />)
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That's your last sign-in.")

    answer = () => {
      throw new Error("offline")
    }
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect Google" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("That didn't work. Try again.")
  })

  it("leaves sign-ins and achievements out when they can't be read", async () => {
    route({ "GET /api/account": () => Response.json(member) })

    render(<Account />)
    expect(await screen.findByRole("button", { name: "Delete account" })).toBeInTheDocument()
    // The account, then its newsletter, achievements, reading and sign-ins.
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
    expect(screen.queryByRole("heading", { name: "Sign-ins" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Achievements" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Your reading" })).not.toBeInTheDocument()
  })

  it("lists a member's achievements, the one on their comments first", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/achievements/mine": () =>
        Response.json({
          achievements: [
            {
              key: "early-member",
              label: "Early member",
              description: "First.",
              badge: "Early member",
              earnedAt: null,
            },
            {
              key: "verified",
              label: "Verified",
              description: "Checked.",
              badge: "Verified",
              earnedAt: null,
            },
          ],
        }),
    })

    render(<Account />)
    expect(await screen.findByRole("heading", { name: "Achievements" })).toBeInTheDocument()
    const items = screen.getAllByRole("listitem")
    expect(items[0]).toHaveTextContent("Early member")
    expect(items[1]).toHaveTextContent("Verified")
  })

  it("leaves achievements out while they're switched off", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/achievements/mine": () => Response.json({}, { status: 404 }),
    })

    render(<Account />)
    expect(await screen.findByRole("button", { name: "Delete account" })).toBeInTheDocument()
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
    expect(screen.queryByRole("heading", { name: "Achievements" })).not.toBeInTheDocument()
  })

  it("shows a member what's kept about their reading", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/reading/mine": () =>
        Response.json({
          articlesRead: 12,
          volumesRead: 1,
          daysVisited: 30,
          currentStreak: 0,
          longestStreak: 1,
        }),
    })

    render(<Account />)
    expect(await screen.findByRole("heading", { name: "Your reading" })).toBeInTheDocument()
    expect(screen.getByText("Articles read").nextElementSibling).toHaveTextContent("12 articles")
    expect(screen.getByText("Volumes read").nextElementSibling).toHaveTextContent("1 volume")
    expect(screen.getByText("Current streak").nextElementSibling).toHaveTextContent("0 days")
    expect(screen.getByText("Longest streak").nextElementSibling).toHaveTextContent("1 day")
  })

  it("leaves volumes out when the site has none to finish", async () => {
    route({
      "GET /api/account": () => Response.json(member),
      "GET /api/auth-links": () => Response.json({ providers: [] }),
      "GET /api/reading/mine": () =>
        Response.json({
          articlesRead: 1,
          volumesRead: null,
          daysVisited: 1,
          currentStreak: 1,
          longestStreak: 1,
        }),
    })

    render(<Account />)
    expect(await screen.findByText("1 article")).toBeInTheDocument()
    expect(screen.queryByText("Volumes read")).not.toBeInTheDocument()
  })
})
