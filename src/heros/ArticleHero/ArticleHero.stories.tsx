import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test"

import { articleFixture, authors } from "@/stories/fixtures/docs"
import { bannerImage, narrationAudio, portraitImage, wideImage } from "@/stories/fixtures/media"
import { LikesProvider } from "@/components/LikeButton"
import { isolatedDocs } from "@/stories/isolatedDocs"
import { stampTableOfContentsAnchors, TableOfContentsProvider } from "@/components/TableOfContents"

import { ArticleHero } from "."

const meta = {
  title: "Heros/ArticleHero",
  component: ArticleHero,
  parameters: { layout: "fullscreen" },
  args: {
    article: articleFixture({
      authors: authors.slice(0, 2),
      publishedAt: "2026-01-12T15:00:00.000Z",
      contentUpdatedAt: "2026-01-12T15:00:00.000Z",
    }),
  },
  decorators: [
    (Story) => (
      <div className="container max-w-3xl py-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ArticleHero>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(
      "The school board races nobody is watching",
    )
    await userEvent.hover(canvasElement.querySelector("#article-dateline")!)
    await waitFor(() =>
      expect(document.querySelector("[data-slot=tooltip-content]")).toHaveTextContent(/2026/),
    )
  },
}

export const Updated: Story = {
  args: {
    article: articleFixture({
      authors: authors.slice(0, 1),
      publishedAt: "2026-01-12T15:00:00.000Z",
      contentUpdatedAt: "2026-01-14T09:30:00.000Z",
    }),
  },
}

export const WithNarration: Story = {
  args: {
    article: articleFixture({
      authors: authors.slice(0, 3),
      narration: { ...narrationAudio, narrator: authors[1] },
    }),
  },
}

/** The page shows the button when the article and the `tableOfContents` experiment both allow it. */
export const WithTableOfContents: Story = {
  args: {
    article: articleFixture({
      authors: authors.slice(0, 2),
      content: stampTableOfContentsAnchors(articleFixture().content),
    }),
    showTableOfContents: true,
  },
  decorators: [
    (Story) => (
      <TableOfContentsProvider>
        <Story />
      </TableOfContentsProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    // Open by default; the button collapses it.
    const button = within(canvasElement).getByRole("button", {
      name: "Collapse table of contents",
    })
    // Open, it's no more filled in than the buttons beside it.
    await expect(button).toHaveStyle({ backgroundColor: "rgba(0, 0, 0, 0)" })
    await userEvent.click(button)
    await expect(button).toHaveAttribute("aria-expanded", "false")
  },
}

/** An article already on Substack gets a button to its post there, before Share. */
export const OnSubstack: Story = {
  args: {
    showComments: true,
    article: {
      ...meta.args.article,
      syndicateToSubstack: true,
      substackUrl: "https://thepragmaticpapers.substack.com/p/an-article",
    },
  },
  play: async ({ canvasElement }) => {
    const controls = canvasElement.querySelector<HTMLElement>("[data-slot=article-meta-controls]")!
    const link = within(controls).getByRole("link", { name: "Read on Substack" })
    await expect(link).toHaveAttribute(
      "href",
      "https://thepragmaticpapers.substack.com/p/an-article",
    )
    // Sized like the comment and share buttons beside it.
    await expect(link.getBoundingClientRect().width).toBe(36)
    await expect(link.querySelector("svg")!.getBoundingClientRect().width).toBe(20)
  },
}

/** The page shows the button while comments are on; it jumps to the Comments heading below the article. */
export const WithComments: Story = {
  args: { showComments: true },
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole("link", { name: "Comments" })
    await expect(link).toHaveAttribute("href", "#comments")
    // The large icon button sizes the icons in this row, not the icons themselves.
    for (const button of [link, within(canvasElement).getByRole("button", { name: "Share" })]) {
      await expect(button.getBoundingClientRect().width).toBe(36)
      await expect(button.querySelector("svg")!.getBoundingClientRect().width).toBe(20)
    }
  },
}

/**
 * The full action row. Every pair of neighbouring glyphs is 16px apart: Play and
 * "Listen", "Listen" and the comment icon (or more, when the row has room to spare),
 * and the comment and share icons. Once Play expands the player, its settings icon
 * keeps the same distance from the comment icon.
 */
export const WithNarrationAndComments: Story = {
  args: {
    showComments: true,
    article: articleFixture({
      authors: authors.slice(0, 2),
      narration: { ...narrationAudio, narrator: authors[1] },
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rect = (el: Element) => el.getBoundingClientRect()
    // The player loads lazily, so wait for it before measuring.
    const playIcon = (await canvas.findByRole("button", { name: "Play" })).querySelector("svg")!
    const label = canvasElement.querySelector("[data-slot=audio-player] span[aria-hidden]")!
    const commentIcon = canvas.getByRole("link", { name: "Comments" }).querySelector("svg")!
    const shareIcon = canvas.getByRole("button", { name: "Share" }).querySelector("svg")!

    await expect(rect(label).left - rect(playIcon).right).toBeCloseTo(16, 0)
    await expect(rect(shareIcon).left - rect(commentIcon).right).toBeCloseTo(16, 0)
    await expect(rect(commentIcon).left - rect(label).right).toBeGreaterThanOrEqual(15.5)

    // Expanded, the player ends with its settings button, an icon button like the rest.
    await userEvent.click(canvas.getByRole("button", { name: "Play" }))
    const settingsIcon = canvas
      .getByRole("button", { name: "Player settings" })
      .querySelector("svg")!
    await waitFor(() => expect(rect(label).width).toBe(0))
    await waitFor(() =>
      expect(rect(commentIcon).left - rect(settingsIcon).right).toBeCloseTo(16, 0),
    )
    await userEvent.click(canvas.getByRole("button", { name: "Pause" }))
  },
}

/** Likes and comments, each with its count, shortened, over the icon. */
export const WithCounts: Story = {
  args: {
    showComments: true,
    article: articleFixture({
      authors: authors.slice(0, 2),
      syndicateToSubstack: true,
      substackUrl: "https://thepragmaticpapers.substack.com/p/an-article",
    }),
  },
  parameters: isolatedDocs("640px"),
  decorators: [
    (Story) => (
      <LikesProvider enabled articleId={1} slug="an-article">
        <Story />
      </LikesProvider>
    ),
  ],
  beforeEach: () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async (input) =>
      Response.json(
        String(input).includes("/likes/")
          ? { count: 1234, liked: true, signedIn: true }
          : { count: 48 },
      ),
    )
    return () => fetchSpy.mockRestore()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const like = await canvas.findByRole("button", { name: "Like 1.2K" })
    const comments = await canvas.findByRole("link", { name: "Comments 48" })
    await expect(like).toHaveTextContent("1.2K")
    await expect(comments).toHaveTextContent("48")
    // A long count stays clear of the next icon.
    const badge = like.querySelector("[data-slot=count-badge]")!.getBoundingClientRect()
    await expect(badge.right).toBeLessThanOrEqual(
      comments.querySelector("svg")!.getBoundingClientRect().left,
    )
  },
}

/**
 * The longest stamps the tooltip can hold: a Wednesday in September at 12:59 p.m.
 * Each one stays on a single line, so "ET" never wraps away from its time.
 */
const longestDates = articleFixture({
  authors: authors.slice(0, 1),
  publishedAt: "2026-09-23T16:59:00.000Z",
  contentUpdatedAt: "2026-09-30T16:59:00.000Z",
})

async function openDatelineTooltip(canvasElement: HTMLElement): Promise<HTMLElement> {
  await userEvent.hover(canvasElement.querySelector("#article-dateline")!)
  return waitFor(() => {
    const tooltip = document.querySelector<HTMLElement>("[data-slot=tooltip-content]")
    expect(tooltip).toHaveTextContent("Wednesday, September 30, 2026 at 12:59 p.m. ET")
    return tooltip!
  })
}

const lineCount = (el: Element): number =>
  Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))

export const LongestDates: Story = {
  args: { article: longestDates },
  play: async ({ canvasElement }) => {
    const tooltip = await openDatelineTooltip(canvasElement)
    await waitFor(() => expect(tooltip.getAnimations()).toHaveLength(0))
    for (const stamp of tooltip.querySelectorAll("dd")) {
      await expect(lineCount(stamp)).toBe(1)
    }
  },
}

/**
 * On a phone the longest stamps can't fit on one line. The tooltip stays inside the
 * screen and breaks before the time, which keeps "12:59 p.m. ET" together.
 */
export const LongestDatesMobile: Story = {
  args: { article: longestDates },
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const tooltip = await openDatelineTooltip(canvasElement)
    await waitFor(() => expect(tooltip.getAnimations()).toHaveLength(0))
    const box = tooltip.getBoundingClientRect()
    await expect(box.left).toBeGreaterThanOrEqual(0)
    await expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    for (const time of tooltip.querySelectorAll("dd [data-slot=time-of-day]")) {
      await expect(lineCount(time)).toBe(1)
    }
  },
}

/** The hero's image, and its shape as the page lays it out. */
const heroShape = (canvasElement: HTMLElement) => {
  const { width, height } = canvasElement.querySelector("img")!.getBoundingClientRect()
  return width / height
}

/** A wide banner keeps its own shape, so nothing at its sides is cut off. */
export const BannerImage: Story = {
  args: { article: articleFixture({ authors: authors.slice(0, 1), heroImage: bannerImage }) },
  play: async ({ canvasElement }) => {
    await expect(heroShape(canvasElement)).toBeCloseTo(1400 / 560, 1)
  },
}

/** A portrait or square image is cropped to 16:9 around its focal point. */
export const PortraitImage: Story = {
  args: { article: articleFixture({ authors: authors.slice(0, 1), heroImage: portraitImage }) },
  play: async ({ canvasElement }) => {
    await expect(heroShape(canvasElement)).toBeCloseTo(16 / 9, 1)
  },
}

/** A banner wider than 4:1 is cropped to 4:1, so the hero never shrinks to a strip. */
export const VeryWideImage: Story = {
  args: { article: articleFixture({ authors: authors.slice(0, 1), heroImage: wideImage }) },
  play: async ({ canvasElement }) => {
    await expect(heroShape(canvasElement)).toBeCloseTo(4, 1)
  },
}
