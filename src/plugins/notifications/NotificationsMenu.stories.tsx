import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test"

import { NotificationsMenu } from "./NotificationsMenu"
import type { NotificationItem } from "./types"

const items: NotificationItem[] = [
  {
    type: "docs",
    id: "unsplash-photos",
    title: "Find a photo on Unsplash without leaving the admin",
    summary:
      "Search Unsplash from any Media upload. The photographer's credit goes into the caption for you.",
    href: "/docs/unsplash-photos",
    date: "2026-10-18T00:00:00.000Z",
    image: {
      url: "/docs-assets/writing/media/unsplash-photos-hero.webp",
      alt: "The Unsplash search in Media uploads with a grid of photos",
    },
  },
  {
    type: "docs",
    id: "experiments",
    title: "Switch beta features on per site in Settings",
    summary: "Experiments let a new feature run on staging before readers on the live site see it.",
    href: "/docs/experiments",
    date: "2026-10-11T00:00:00.000Z",
    image: {
      url: "/docs-assets/editing/site-settings/experiments-hero.webp",
      alt: "The Site Settings switch for the Ticker experiment, turned on",
    },
  },
]

const meta = {
  title: "Admin/NotificationsMenu",
  component: NotificationsMenu,
  args: {
    items,
    unread: ["docs:unsplash-photos"],
    types: [
      {
        slug: "docs",
        label: "Docs",
        description: "New features in the admin, and how to use them.",
      },
    ],
    muted: [],
    indexes: [{ type: "docs", label: "See all", href: "/docs/whats-new" }],
    onOpen: fn(),
    onMarkAllRead: fn(),
    onMutedChange: fn(),
  },
} satisfies Meta<typeof NotificationsMenu>

export default meta
type Story = StoryObj<typeof meta>

// The dropdown renders in a portal on <body>, outside the story's canvas, so it's found
// through `screen`.
export const Unread: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    const bell = canvas.getByRole("button", { name: "Notifications, 1 unread" })
    // The count's red is a token outside the admin's data-theme, so it fills here too.
    const count = bell.querySelector('[data-slot="badge"]')!
    await expect(getComputedStyle(count).backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
    await userEvent.click(bell)

    const item = await screen.findByRole("link", { name: /Find a photo on Unsplash.*\(unread\)/ })
    await waitFor(() => expect(item).toBeVisible())
    await expect(item).toHaveAttribute("href", "/docs/unsplash-photos")
    // The thumbnail is decorative, so the link's name is still its title.
    await expect(item.querySelector("img")).toHaveAttribute(
      "src",
      "/docs-assets/writing/media/unsplash-photos-hero.webp",
    )
    // Every thumbnail is a picture that exists: a doc that moves takes its pictures along.
    const thumbnails = Array.from(
      document.querySelectorAll<HTMLImageElement>('img[src^="/docs-assets/"]'),
    )
    await expect(thumbnails.length).toBeGreaterThan(0)
    await waitFor(() => {
      for (const image of thumbnails) expect(image.complete && image.naturalWidth > 0).toBe(true)
    })
    await expect(screen.getByText("October 18, 2026")).toBeVisible()
    await expect(screen.getByRole("link", { name: "See all" })).toHaveAttribute(
      "href",
      "/docs/whats-new",
    )

    await userEvent.click(item)
    await expect(args.onOpen).toHaveBeenCalledWith("docs:unsplash-photos")
    await userEvent.click(screen.getByRole("button", { name: "Mark all as read" }))
    await expect(args.onMarkAllRead).toHaveBeenCalledOnce()
  },
}

export const Settings: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))
    await userEvent.click(await screen.findByRole("button", { name: "Notification settings" }))

    const docs = await screen.findByRole("checkbox", { name: /Docs/ })
    await expect(docs).toBeChecked()
    await userEvent.click(docs)
    await expect(args.onMutedChange).toHaveBeenCalledWith(["docs"])
  },
}

export const Empty: Story = {
  args: { items: [], unread: [], muted: ["docs"], indexes: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }))
    await waitFor(() => expect(screen.getByText("Nothing new.")).toBeVisible())
  },
}

/** A byline sits after the date, outside its `<time>`, which holds only the date. */
export const Byline: Story = {
  args: { items: [{ ...items[0]!, byline: "By Claude" }, items[1]!] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))
    const byline = await screen.findByText(/· By Claude/)
    await waitFor(() => expect(byline).toBeVisible())
    const time = byline.querySelector("time")
    await expect(time).toHaveAttribute("datetime", "2026-10-18")
    await expect(time).not.toHaveTextContent("Claude")
  },
}

export const ShowMe: Story = {
  args: {
    items: [
      {
        type: "docs",
        id: "guided-tours",
        title: "Take a guided tour of a feature in the admin",
        summary:
          "Show me walks you through a feature on the real screens, one step at a time. Read more opens its doc.",
        href: "/docs/guided-tours",
        showMe: "/admin?tour=articles",
        date: "2026-10-18T00:00:00.000Z",
        image: {
          url: "/docs-assets/writing/getting-started/guided-tours-hero.webp",
          alt: "A help doc in the bell with two buttons, Show me and Read more",
        },
      },
      ...items,
    ],
    unread: ["docs:guided-tours"],
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))

    // A tour runs in the admin, so Show me stays in this tab; Read more opens the doc beside it.
    const showMe = await screen.findByRole("link", { name: /Show me: Take a guided tour/ })
    await waitFor(() => expect(showMe).toBeVisible())
    await expect(showMe).toHaveAttribute("href", "/admin?tour=articles")
    await expect(showMe).not.toHaveAttribute("target")
    const readMore = screen.getByRole("link", { name: /Read more: Take a guided tour/ })
    await expect(readMore).toHaveAttribute("href", "/docs/guided-tours")
    await expect(readMore).toHaveAttribute("target", "_blank")
    // Items without a tour are still one link.
    await expect(screen.getByRole("link", { name: /Find a photo on Unsplash/ })).toHaveAttribute(
      "href",
      "/docs/unsplash-photos",
    )

    await userEvent.click(readMore)
    await expect(args.onOpen).toHaveBeenCalledWith("docs:guided-tours")
  },
}
