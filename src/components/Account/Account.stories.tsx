import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test"

import { cardRoleLabel } from "@/collections/Users/cardRole"
import { CARD_BACKGROUNDS } from "@/collections/Users/cardBackground"
import type { HeldAchievement, MyReading, NextGoal } from "@/plugins/achievements"
import type { MyLikes } from "@/plugins/likes"
import { RULES } from "@/plugins/achievements/rules"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { LinkedProvider } from "@/plugins/sso/types"
import { withBetaFeatures } from "@/stories/fixtures/betaFeatures"
import { landscapeImage, squareImage } from "@/stories/fixtures/media"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { Account } from "."
import type { CardPieces, PublishedPiece } from "./cardPieces"

const pieceOf = (
  kind: PublishedPiece["kind"],
  name: string,
  picture: string,
  [width, height]: [number, number],
  settings: Partial<PublishedPiece> = {},
): PublishedPiece => ({
  kind,
  name,
  image: { src: `/cards/${picture}.webp`, width, height },
  ...settings,
})

/** As if published, with the site's own pictures. */
const openPieces: CardPieces = {
  "cream-paper": pieceOf("paper", "Cream paper", "cream-paper", [1120, 1120], {
    tone: "light",
    tileSize: 560,
    textColor: "#1f1c18",
    mutedColor: "#57524a",
  }),
  "cloth-paper": pieceOf("paper", "Green cloth", "cloth-paper", [760, 760], {
    tone: "dark",
    tileSize: 380,
    textColor: "#f2ead6",
    mutedColor: "#dfd8c0",
  }),
  "gold-trim": pieceOf("trim", "Gold foil", "gold-trim", [240, 240], { paleBrightness: 0.68 }),
  "leather-corners": pieceOf("corners", "Leather corners", "leather-corners", [384, 384]),
  "perforation-pinholes": pieceOf("perforation", "Pinholes", "perforation-pinholes", [288, 28]),
  "gold-seal": pieceOf("mark", "Gold seal", "gold-seal", [280, 280], { finish: "foil", size: 124 }),
  "ink-well-read": pieceOf("mark", "Ink: Well read", "ink-well-read", [380, 211], {
    finish: "ink",
    ink: "green",
    size: 96,
  }),
  "stamp-night-owl": pieceOf("mark", "Stamp: Night owl", "stamp-night-owl", [232, 289], {
    finish: "postage",
    size: 132,
    tilt: 5,
  }),
}

const member: AccountSummary = {
  name: "Ada Reader",
  email: "ada@example.com",
  image: null,
  joinedAt: "2026-10-18T12:00:00.000Z",
  role: null,
  settings: { cardBackground: null },
  choices: { cardBackground: CARD_BACKGROUNDS },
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
    {
      title: "Advanced Studies in Memes",
      href: "/volumes/2",
      number: 2,
      articles: 6,
      read: 5,
      next: null,
    },
    {
      title: "Floor Time",
      href: "/volumes/3",
      number: 3,
      articles: 8,
      read: 2,
      next: { title: "Who Holds the Floor", href: "/articles/who-holds-the-floor", image: null },
    },
  ],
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
  volumes: [],
  recent: [],
}

const goal = (rule: string, starter: string, label: string, title: string): NextGoal => ({
  key: starter,
  rule,
  starter,
  label,
  how: RULES.find(({ key }) => key === rule)?.how ?? "",
  article: { title, href: `/articles/${starter}`, image: null },
  volume: null,
  topic: null,
  progress: null,
  gives: null,
})
const firstListen = goal("firstListen", "listener", "First listen", "The Courts After November")
const firstGoals: NextGoal[] = [
  goal("firstArticle", "first-article", "First article", "What the Blue Wave Actually Bought"),
  firstListen,
  goal("firstComment", "first-comment", "First comment", "How We Weight the Poll Average"),
]
const laterGoals: NextGoal[] = [
  {
    ...goal("firstVolume", "cover-to-cover", "First volume", "The Online Persona"),
    volume: { title: "Advanced Studies in Memes", href: "/volumes/2", number: 2 },
    progress: { done: 5, total: 6 },
    gives: { name: "First edition stamp", image: "/cards/stamp-first-edition.webp" },
  },
  {
    ...goal("fiveTopics", "explorer", "Explorer", "Who Pays for a Tariff"),
    topic: "Economy",
    progress: { done: 2, total: 5 },
    gives: { name: "Well read ink stamp", image: "/cards/ink-well-read.webp", ink: true },
  },
  firstListen,
]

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
function serve(account: AccountSummary | null, { isNew = false, cards = true } = {}) {
  return () => {
    const goals = cards ? laterGoals : laterGoals.map((one) => ({ ...one, gives: null }))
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
      if (url.endsWith("/achievements/next")) {
        return Response.json({ goals: isNew ? firstGoals : goals })
      }
      if (url.endsWith("/reading/mine")) return Response.json(isNew ? nothingRead : reading)
      if (url.endsWith("/likes/mine")) return Response.json(isNew ? { articles: [] } : likes)
      if (url.endsWith("/card/pieces")) return Response.json(openPieces)
      if (url.endsWith("/card/mine")) {
        const design: unknown = init?.method === "PUT" ? JSON.parse(String(init.body)) : null
        return Response.json({ design, pieces: openPieces })
      }
      if (url.endsWith("/account") && current && init?.method === "PATCH") {
        const { name = current.name, ...settings } = JSON.parse(String(init.body)) as {
          name?: string
        }
        const { cardRole } = settings as { cardRole?: string }
        const role = cardRole ? cardRoleLabel(cardRole) : current.role
        current = { ...current, name, role, settings: { ...current.settings, ...settings } }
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
  args: { cards: true },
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
    await expect(await canvas.findByRole("link", { name: "Read the last one" })).toHaveAttribute(
      "href",
      "/articles/cover-to-cover",
    )
    await expect(canvas.getByText("5 of 6 articles read in Volume 2")).toBeInTheDocument()
    const keepReading = canvas.getByRole("heading", { name: "Keep reading" }).parentElement!
    await expect(within(keepReading).getAllByRole("listitem")).toHaveLength(1)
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

/** A reader puts a card together from the published pieces. */
export const Designer: Story = {
  beforeEach: serve(member),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("tab", { name: "Design" }))
    await userEvent.click(await canvas.findByRole("radio", { name: "Green cloth" }))
    await userEvent.click(canvas.getByRole("tab", { name: "Edge" }))
    await userEvent.click(canvas.getByRole("radio", { name: "Gold foil" }))
    await userEvent.click(canvas.getByRole("tab", { name: "Marks" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Stamp: Night owl" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Ink: Well read" }))
    await userEvent.click(canvas.getByRole("radio", { name: "White" }))
    const card = canvas.getByRole("region", { name: "Your card" })
    await expect(card.querySelector("[data-paper]")).toHaveAttribute("data-paper", "cloth")
    await expect(card.querySelector("[data-ink]")).toHaveAttribute("data-ink", "white")
    await userEvent.click(canvas.getByRole("button", { name: "Save card" }))
    await expect(await canvas.findByText("Saved.")).toBeInTheDocument()
  },
}

/** The same, by clicking on the card. */
export const DesignerOnTheCard: Story = {
  beforeEach: serve(member),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await canvas.findByRole("tab", { name: "Design" }))
    await userEvent.click(await canvas.findByRole("button", { name: "Change the edge" }))
    const edges = within(await page.findByRole("dialog", { name: "Edge" }))
    await userEvent.click(edges.getByRole("radio", { name: "Gold foil" }))
    await userEvent.keyboard("{Escape}")
    // One corner's box stands for all four: the others are part of the edge.
    const corner = canvas.getByRole("button", { name: "Change the corners" })
    const edge = canvas.getByRole("button", { name: "Change the edge" })
    const { left, top, right, bottom } = edge.getBoundingClientRect()
    const at = (x: number, y: number) =>
      canvasElement.ownerDocument.elementFromPoint(x, y)?.closest("button")
    await waitFor(() => expect(at(left + 20, top + 20)).toBe(corner))
    await expect(at(right - 12, top + 12)).toBe(edge)
    await expect(at(right - 12, bottom - 12)).toBe(edge)
    await expect(at(left + 44, top + 44)).toBe(corner)
    await expect(at(left + 56, top + 25)).toBe(edge)
    await expect(at(right - 56, top + 25)).toBe(edge)
    // The name's box lets the click through to the paper, which covers the card.
    const tag = canvas.getByText("Paper", { selector: "span" }).getBoundingClientRect()
    await expect(at(tag.left + 20, tag.bottom + 12)).toBe(
      canvas.getByRole("button", { name: "Change the paper" }),
    )
    // The pins' box stops short of the turn button.
    const pinsBox = canvas.getByRole("button", { name: "Change the pins" })
    const row = pinsBox.getBoundingClientRect()
    await expect(at(row.left + 4, row.bottom - 8)).toBe(pinsBox)
    await expect(at(row.right - 6, row.top + 6)).not.toBe(pinsBox)
    await userEvent.click(corner)
    await expect(await page.findByRole("dialog", { name: "Corners" })).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await userEvent.click(await canvas.findByRole("button", { name: "Add a mark" }))
    const marks = within(await page.findByRole("dialog"))
    await userEvent.click(marks.getByRole("radio", { name: "Stamp: Night owl" }))
    const card = canvas.getByRole("region", { name: "Your card" })
    await userEvent.keyboard("{Escape}")
    const stamp = card.querySelector("[data-mark]")!.getBoundingClientRect()
    const stampBox = canvas.getByRole("button", { name: "Change Stamp: Night owl" })
    await expect(stampBox.getBoundingClientRect().top).toBeCloseTo(stamp.top, 0)
    await expect(stampBox.getBoundingClientRect().left).toBeCloseTo(stamp.left, 0)
    const lastTotal = canvas.getByRole("button", { name: "Change Days visited" })
    await expect(lastTotal.getBoundingClientRect().right).toBeLessThan(stamp.left)
    await userEvent.click(lastTotal)
    const totals = within(await page.findByRole("dialog"))
    await userEvent.click(totals.getByRole("radio", { name: "Longest streak" }))
    await expect(within(card).getByText("longest streak")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await userEvent.click(canvas.getByRole("button", { name: "Change the pins" }))
    const pins = within(await page.findByRole("dialog"))
    await userEvent.click(pins.getByRole("checkbox", { name: "Email verified" }))
    await expect(within(card).queryByText("Email verified")).not.toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await userEvent.click(canvas.getByRole("button", { name: "Change the photo" }))
    const photos = within(await page.findByRole("dialog"))
    await userEvent.click(photos.getByRole("radio", { name: "Green" }))
    await expect(card.querySelector("[data-trim]")).toHaveAttribute("data-trim", "gold")
    await expect(card.querySelector("[data-mark]")).toHaveAttribute("data-mark", "nightOwl")
  },
}

/** Just signed up with Destiny.gg, which shares no email address. */
export const NewReader: Story = {
  beforeEach: serve({ ...member, name: "DestinyFan", email: null }, { isNew: true }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText(/Verify your email to earn your first/)).toBeVisible()
    await expect(await canvas.findByRole("link", { name: "Read it" })).toBeInTheDocument()
    await expect(canvas.queryByRole("heading", { name: "Keep reading" })).not.toBeInTheDocument()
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

/** Someone with several roles picks the one on their card by clicking it. */
export const DesignerForStaff: Story = {
  beforeEach: serve({
    ...member,
    role: "Editor",
    settings: { cardBackground: null, cardRole: null },
    choices: { ...member.choices, cardRole: ["editor", "writer", "narrator"] },
    managedInAdmin: true,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const page = within(canvasElement.ownerDocument.body)
    await userEvent.click(await canvas.findByRole("tab", { name: "Design" }))
    const role = await canvas.findByRole("button", { name: "Change the role" })
    const { left, top, width, height } = role.getBoundingClientRect()
    await expect(
      canvasElement.ownerDocument.elementFromPoint(left + width / 2, top + height / 2),
    ).toBe(role)
    await userEvent.click(role)
    await userEvent.click(await page.findByRole("menuitemradio", { name: "Narrator" }))
    await waitFor(() =>
      expect(canvas.getByRole("region", { name: "Your card" })).toHaveTextContent("Narrator"),
    )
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

/** Cards are switched off: the page says the same in words. */
export const WithoutCards: Story = {
  args: { cards: false },
  decorators: [withBetaFeatures()],
  beforeEach: serve(member, { cards: false }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText("Early member")).toBeVisible()
    await expect(await canvas.findByRole("link", { name: "Read the last one" })).toBeVisible()
    await expect(canvas.getAllByRole("heading", { name: "Achievements" })).toHaveLength(1)
    await expect(canvas.queryByRole("region", { name: "Your card" })).not.toBeInTheDocument()
    await expect(canvas.queryByRole("tab", { name: "Design" })).not.toBeInTheDocument()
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
