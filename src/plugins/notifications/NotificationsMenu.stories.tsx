import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test"

import { applyPayloadAdminTheme, withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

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
      url: "/docs-assets/content/media-hero.webp",
      alt: "The Unsplash search in Media uploads with a grid of photos",
    },
  },
  {
    type: "docs",
    id: "ticker",
    title: "Hide a post from the ticker",
    summary: "The ticker under the header shows our live broadcasts and latest posts.",
    href: "/docs/site/ticker",
    date: "2026-10-11T00:00:00.000Z",
    image: {
      url: "/docs-assets/site/ticker-hero.webp",
      alt: "The ticker showing a live YouTube broadcast beside our latest posts",
    },
  },
]

const meta = {
  title: "Admin/NotificationsMenu",
  component: NotificationsMenu,
  decorators: [withPayloadAdminTheme],
  beforeEach: applyPayloadAdminTheme,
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
    onRead: fn(),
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
    await userEvent.click(bell)

    const item = await screen.findByRole("link", { name: /Find a photo on Unsplash.*\(unread\)/ })
    await waitFor(() => expect(item).toBeVisible())
    await expect(item).toHaveAttribute("href", "/docs/unsplash-photos")
    const picture = item.closest("li")!.querySelector("img")!
    await expect(picture).toHaveAttribute("src", "/docs-assets/content/media-hero.webp")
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
    await expect(args.onRead).toHaveBeenCalledTimes(1)
    await expect(args.onRead).toHaveBeenCalledWith("docs:unsplash-photos")
    // Payload's Popup closes on a click inside it unless told not to.
    await expect(item).toBeVisible()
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

/** More than fits: the panel stops short of the bottom of the screen, and its list scrolls. */
export const Long: Story = {
  args: {
    items: Array.from({ length: 30 }, (_, i) => ({ ...items[i % 2]!, id: `doc-${i}` })),
    unread: [],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())

    const { top, bottom } = panel.getBoundingClientRect()
    await expect(top).toBeGreaterThanOrEqual(0)
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight)

    const list = panel.querySelector(".notifications-menu__body")!
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    list.scrollTop = list.scrollHeight
    await expect(screen.getByRole("link", { name: "See all" })).toBeVisible()
    await expect(list.scrollTop).toBeGreaterThan(0)
  },
}

/** Moving through the panel with the keyboard: each link shows where focus is. */
export const KeyboardFocus: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())

    for (const name of [/Find a photo on Unsplash/, "See all"]) {
      const link = screen.getByRole("link", { name })
      for (let i = 0; i < 10 && document.activeElement !== link; i++) await userEvent.tab()
      await expect(link).toHaveFocus()
      const ring = link.closest("li") ? "::after" : undefined
      await expect(getComputedStyle(link, ring).outlineStyle).toBe("solid")
    }
  },
}

/** A square around the image's focal point: here the left of a wide picture, not its middle. */
export const FocalPoint: Story = {
  args: {
    items: [
      { ...items[1]!, image: { ...items[1]!.image!, position: "0% 50%" } },
      { ...items[0]!, id: "middle" },
    ],
    unread: [],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())
    const [left, middle] = [...panel.querySelectorAll("img")]
    await expect(getComputedStyle(left!).objectFit).toBe("cover")
    await expect(getComputedStyle(left!).objectPosition).toBe("0% 50%")
    await expect(getComputedStyle(middle!).objectPosition).toBe("50% 50%")
  },
}

/** A short item's thumbnail is square; a longer one's is as tall as its text. */
export const ThumbnailHeight: Story = {
  args: {
    items: [
      { ...items[0]!, title: "Short", summary: "One line." },
      { ...items[1]!, title: "A long title that wraps. ".repeat(6), byline: "By Claude" },
    ],
    unread: [],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())
    const [short, long] = [...panel.querySelectorAll("img")].map((image) => ({
      box: image.getBoundingClientRect(),
      text: image
        .closest("li")!
        .querySelector(".notifications-menu__text")!
        .getBoundingClientRect(),
    }))
    await expect(short!.box.height).toBe(short!.box.width)
    await expect(long!.box.height).toBeGreaterThan(long!.box.width)
    await expect(long!.box.height).toBeCloseTo(long!.text.height, 0)
  },
}

/**
 * The dot sits on the thumbnail's corner, or beside the title of an item with no picture.
 * Clicking it marks the item as read without opening it, and it's big enough to tap.
 */
export const UnreadDot: Story = {
  args: {
    items: [items[0]!, { ...items[1]!, image: undefined }],
    unread: ["docs:unsplash-photos", "docs:ticker"],
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 2 unread" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())

    const [onThumbnail, byTitle] = screen.getAllByRole("button", { name: /^Mark as read: / })
    const dotBox = (button: Element) => {
      const { left, top } = button.getBoundingClientRect()
      const dot = getComputedStyle(button, "::before")
      return {
        x: left + parseFloat(dot.left) + parseFloat(dot.width) / 2,
        y: top + parseFloat(dot.top) + parseFloat(dot.height) / 2,
      }
    }
    const corner = panel.querySelector(".notifications-menu__thumbnail")!.getBoundingClientRect()
    await expect(Math.abs(dotBox(onThumbnail!).x - corner.left)).toBeLessThan(2)
    await expect(Math.abs(dotBox(onThumbnail!).y - corner.top)).toBeLessThan(2)

    const title = panel.querySelectorAll(".notifications-menu__title")[1]!
    const text = document.createRange()
    text.selectNodeContents(title)
    const line = text.getClientRects()[0]!
    await expect(Math.abs(dotBox(byTitle!).y - (line.top + line.height / 2))).toBeLessThan(1.5)
    await expect(byTitle!.getBoundingClientRect().right).toBeLessThanOrEqual(line.left + 1)

    // WCAG's smallest target, and no bigger than the dot needs: the picture opens the item.
    const target = onThumbnail!.getBoundingClientRect()
    await expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(24)
    await expect(document.elementFromPoint(target.left + 2, target.top + 2)).toBe(onThumbnail)
    const link = screen.getByRole("link", { name: /^Find a photo/ })
    await expect(document.elementFromPoint(corner.left + 20, corner.top + 20)).toBe(link)

    await userEvent.click(onThumbnail!)
    await expect(args.onRead).toHaveBeenCalledTimes(1)
    await expect(args.onRead).toHaveBeenCalledWith("docs:unsplash-photos")
    await expect(panel).toBeVisible()
  },
}

/** Few enough to fit: the panel is only as tall as they are. */
export const Short: Story = {
  args: { items: [items[0]!], unread: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications" }))
    const panel = await screen.findByRole("dialog", { name: "What's new" })
    await waitFor(() => expect(panel).toBeVisible())
    const list = panel.querySelector(".notifications-menu__body")!
    await expect(list.scrollHeight).toBe(list.clientHeight)
  },
}

/** A byline sits after the date, outside its `<time>`, which holds only the date. */
export const Byline: Story = {
  args: {
    items: [
      {
        ...items[0]!,
        byline: "By Claude",
        avatar: { url: "/storybook-assets/square.svg", initials: "CL" },
      },
      { ...items[1]!, byline: "By Sam Writer", avatar: { initials: "SW" } },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))
    const byline = await screen.findByText(/By Claude/)
    await waitFor(() => expect(byline).toBeVisible())
    const line = byline.closest(".notifications-menu__date")!
    const time = line.querySelector("time")
    await expect(time).toHaveAttribute("datetime", "2026-10-18")
    await expect(time).not.toHaveTextContent("Claude")
    const picture = line.querySelector("img")!
    await expect(picture).toHaveAttribute("src", "/storybook-assets/square.svg")
    const initials = screen.getByText("SW")
    await expect(initials).toBeVisible()

    const middle = (element: Element) => {
      const { top, height } = element.getBoundingClientRect()
      return top + height / 2
    }
    await expect(Math.abs(middle(picture) - middle(byline))).toBeLessThan(1)
    await expect(
      Math.abs(middle(initials) - middle(screen.getByText("By Sam Writer"))),
    ).toBeLessThan(1)
  },
}

export const ShowMe: Story = {
  args: {
    items: [
      {
        type: "docs",
        id: "guided-tours",
        title: "Take a guided tour of a feature in the admin",
        summary: "Show me walks you through a feature on the real screens, one step at a time.",
        href: "/docs/guided-tours",
        showMe: "/admin?tour=articles",
        date: "2026-10-18T00:00:00.000Z",
        image: {
          url: "/docs-assets/getting-started/guided-tours-hero.webp",
          alt: "A help doc in the bell with a Show me link",
        },
      },
      ...items,
    ],
    unread: ["docs:guided-tours"],
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Notifications, 1 unread" }))

    // A tour runs in the admin, so Show me stays in this tab; the rest of the item opens the doc
    // beside it.
    const showMe = await screen.findByRole("link", { name: /Show me: Take a guided tour/ })
    await waitFor(() => expect(showMe).toBeVisible())
    await expect(showMe).toHaveAttribute("href", "/admin?tour=articles")
    await expect(showMe).not.toHaveAttribute("target")
    const item = screen.getByRole("link", { name: /^Take a guided tour/ })
    await expect(item).toHaveAttribute("href", "/docs/guided-tours")
    await expect(item).toHaveAttribute("target", "_blank")
    await expect(screen.queryByRole("link", { name: /Show me: Find a/ })).not.toBeInTheDocument()

    const at = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return document.elementFromPoint(left + width / 2, top + height / 2)
    }
    const row = item.closest("li")!
    await expect(at(showMe)).toBe(showMe)
    for (const part of ["img", ".notifications-menu__summary", "time"]) {
      await expect(at(row.querySelector(part)!)).toBe(item)
    }

    // Following it would leave the story's page.
    document.addEventListener("click", (event) => event.preventDefault(), { once: true })
    await userEvent.click(showMe)
    await expect(args.onRead).toHaveBeenCalledWith("docs:guided-tours")
  },
}
