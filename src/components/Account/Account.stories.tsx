import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, within } from "storybook/test"

import { OPEN_CARD_BACKGROUNDS, type SpecialCard } from "@/collections/Users/cardBackground"
import type { HeldAchievement, MyReading } from "@/plugins/achievements"
import type { MyLikes } from "@/plugins/likes"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { LinkedProvider } from "@/plugins/sso/types"
import { withBetaFeatures } from "@/stories/fixtures/betaFeatures"
import { landscapeImage, squareImage } from "@/stories/fixtures/media"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { Account } from "."

const member: AccountSummary = {
  name: "Ada Reader",
  email: "ada@example.com",
  image: null,
  joinedAt: "2026-10-18T12:00:00.000Z",
  role: null,
  settings: { cardBackground: null },
  choices: { cardBackground: OPEN_CARD_BACKGROUNDS },
  managedInAdmin: false,
}

const signedOut: SignedOutAccount = {
  message: "Sign in first.",
  providers: [
    { id: "google", label: "Google" },
    { id: "discord", label: "Discord" },
  ],
}

const links: LinkedProvider[] = [
  { id: "google", label: "Google", linked: false },
  { id: "discord", label: "Discord", linked: true },
  { id: "destiny", label: "Destiny.gg", linked: false },
]

const achievements: HeldAchievement[] = [
  {
    key: "1",
    label: "Early member",
    description: "One of the first readers to make an account.",
    starter: "early-member",
    badge: { key: "early-member", label: "Early member" },
    earnedAt: "2026-10-18T12:00:00.000Z",
  },
  {
    key: "2",
    label: "Email verified",
    description: "Your sign-in provider verified your email address.",
    starter: "verified",
    badge: null,
    earnedAt: null,
  },
]

const reading: MyReading = {
  articlesRead: 14,
  volumesRead: 1,
  daysVisited: 23,
  currentStreak: 4,
  longestStreak: 9,
  volumes: [
    { title: "Advanced Studies in Memes", href: "/volumes/2", number: 2, articles: 6, read: 5 },
    { title: "Floor Time", href: "/volumes/3", number: 3, articles: 8, read: 8 },
  ],
  next: {
    title: "The Online Persona: Performance and Authenticity",
    href: "/articles/the-online-persona",
    image: landscapeImage,
    volume: { title: "Advanced Studies in Memes", number: 2 },
  },
  recent: [
    {
      title: "How a Judicial Nomination Reaches the Floor",
      href: "/articles/nomination",
      image: landscapeImage,
      readAt: "2026-12-20T12:00:00.000Z",
    },
  ],
}
const nothingRead: MyReading = {
  articlesRead: 0,
  volumesRead: 0,
  daysVisited: 1,
  currentStreak: 1,
  longestStreak: 1,
  volumes: reading.volumes!.map((volume) => ({ ...volume, read: 0 })),
  next: null,
  recent: [],
}

const likes: MyLikes = {
  articles: [
    {
      title: "How We Weight the Poll Average",
      href: "/articles/poll-average",
      image: landscapeImage,
      likedAt: "2026-12-18T12:00:00.000Z",
    },
  ],
}

/** Answers the page's requests: signed in as `account`, or a 401 when it's null. */
function serve(account: AccountSummary | null, { isNew = false } = {}) {
  return () => {
    let current = account
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith("/newsletter/subscription")) {
        return Response.json({ email: account?.email ?? null, status: "subscribed" })
      }
      if (url.endsWith("/auth-links")) return Response.json({ providers: links })
      if (url.endsWith("/achievements/mine")) {
        return Response.json({ achievements: isNew ? [] : achievements })
      }
      if (url.endsWith("/reading/mine")) return Response.json(isNew ? nothingRead : reading)
      if (url.endsWith("/likes/mine")) return Response.json(isNew ? { articles: [] } : likes)
      if (url.endsWith("/account") && current && init?.method === "PATCH") {
        const { name = current.name, ...settings } = JSON.parse(String(init.body)) as {
          name?: string
        }
        current = { ...current, name, settings: { ...current.settings, ...settings } }
        return Response.json(current)
      }
      if (url.endsWith("/account")) {
        return current ? Response.json(current) : Response.json(signedOut, { status: 401 })
      }
      return Response.json({})
    })
    return () => fetchSpy.mockRestore()
  }
}

const meta = {
  title: "Components/Account",
  component: Account,
  parameters: isolatedDocs("900px"),
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-2xl space-y-10 p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Account>

export default meta
type Story = StoryObj<typeof meta>

export const Member: Story = {
  beforeEach: serve(member),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const card = await canvas.findByRole("region", { name: "Your card" })
    await expect(await within(card).findByText("Early member")).toBeInTheDocument()
    await expect(await canvas.findByText("Next in Volume 2")).toBeInTheDocument()
    await expect(
      canvas.getByRole("link", { name: "How a Judicial Nomination Reaches the Floor" }),
    ).toHaveAttribute("href", "/articles/nomination")
    await expect(await canvas.findByRole("heading", { name: "You liked" })).toBeInTheDocument()
  },
}

export const Settings: Story = {
  beforeEach: serve({ ...member, settings: { cardBackground: "banknote" } }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("tab", { name: "Settings" }))
    const name = await canvas.findByRole("textbox", { name: "Display name" })
    await userEvent.clear(name)
    await userEvent.type(name, "Ada L.")
    await userEvent.click(canvas.getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("Saved.")).toBeInTheDocument()
    await expect(canvas.getByRole("region", { name: "Your card" })).toHaveTextContent("Ada L.")

    await expect(canvas.getByRole("radio", { name: "Banknote" })).toBeChecked()
    await userEvent.click(canvas.getByRole("radio", { name: "Bookcloth" }))
    await expect(canvas.getByRole("radio", { name: "Bookcloth" })).toBeChecked()

    // Their only sign-in can't be disconnected.
    await expect(await canvas.findByRole("button", { name: "Disconnect Discord" })).toBeDisabled()
    await expect(canvas.getByRole("button", { name: "Connect Destiny.gg" })).toBeEnabled()

    await userEvent.click(canvas.getByRole("button", { name: "Delete account" }))
    await expect(canvas.getByRole("button", { name: "Yes, delete my account" })).toBeInTheDocument()
  },
}

const withCard = (cardBackground: SpecialCard) => ({
  ...member,
  settings: { cardBackground },
  choices: { cardBackground: [...OPEN_CARD_BACKGROUNDS, cardBackground] },
})

/** Special cards look the same in both of the site's themes: try them with the toolbar's. */
export const Postmarked: Story = { beforeEach: serve(withCard("postmarked")) }
export const Gilt: Story = { beforeEach: serve(withCard("gilt")) }
export const Engraved: Story = {
  beforeEach: serve(withCard("engraved")),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("tab", { name: "Settings" }))
    await expect(canvas.getByRole("radio", { name: "Engraved" })).toBeChecked()
    const paper = canvasElement.querySelector("[style*='banknote-paper.webp']")
    await expect(paper).toBeInTheDocument()
  },
}
export const Embossed: Story = {
  beforeEach: serve(withCard("embossed")),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("tab", { name: "Settings" }))
    await expect(canvas.getByRole("radio", { name: "Embossed" })).toBeChecked()
    await expect(canvas.queryByRole("radio", { name: "Gilt" })).not.toBeInTheDocument()
  },
}

/** Just signed up with Destiny.gg, which shares no email address. */
export const NewReader: Story = {
  beforeEach: serve({ ...member, name: "DestinyFan", email: null }, { isNew: true }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText(/Verify your email to earn your first/)).toBeVisible()
    await expect(
      await canvas.findByRole("heading", { name: "Start with a volume" }),
    ).toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Settings" }))
    await expect(await canvas.findByRole("region", { name: "Sign-ins" })).toHaveFocus()
    await expect(canvas.queryByText(/@/)).not.toBeInTheDocument()
  },
}

export const Staff: Story = {
  beforeEach: serve({
    ...member,
    name: "Grace Editor",
    image: squareImage.url!,
    role: "Editor",
    settings: { cardBackground: "graph", cardRole: null },
    choices: { ...member.choices, cardRole: ["editor", "writer", "narrator"] },
    managedInAdmin: true,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("region", { name: "Your card" })).toHaveTextContent(
      "Editor",
    )
    await userEvent.click(canvas.getByRole("tab", { name: "Settings" }))
    await expect(await canvas.findByRole("radio", { name: "Editor" })).toBeChecked()
    await expect(await canvas.findByRole("link", { name: "Open the admin" })).toHaveAttribute(
      "href",
      "/admin/account",
    )
    await expect(canvas.queryByRole("button", { name: "Delete account" })).not.toBeInTheDocument()
  },
}

/** While accounts and achievements are betas, a flask on the card says so for each. */
export const Beta: Story = {
  decorators: [withBetaFeatures()],
  beforeEach: serve(member),
  play: async ({ canvasElement }) => {
    const card = await within(canvasElement).findByRole("region", { name: "Your card" })
    const heading = await within(card).findByRole("heading", { name: "Achievements" })
    await expect(within(heading).getByRole("button", { name: "Beta feature" })).toBeInTheDocument()
  },
}

export const SignedOut: Story = {
  beforeEach: serve(null),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText(/not signed in/)).toBeInTheDocument()
    await expect(canvas.getByRole("button", { name: "Continue with Discord" })).toBeEnabled()
  },
}
