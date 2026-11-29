import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { Byline } from "@/components/Authors/Byline"
import { toBylineAuthor } from "@/components/Authors/BylineAuthor"
import { authors } from "@/stories/fixtures/docs"
import { landscapeImage, squareImage } from "@/stories/fixtures/media"

import { Tile, TileList } from "."

const meta = {
  title: "Components/Tile",
  component: Tile,
  args: {
    href: "/articles/the-case",
    title: "The Case for a Pragmatic Senate",
    image: landscapeImage,
    summary: "Why the chamber's rules matter more than its majorities, and what to change first.",
    byline: <Byline size="sm" authors={authors.slice(0, 2).map(toBylineAuthor)} />,
    badges: [
      { label: "Politics", href: "/topics/politics" },
      { label: "Ethics", href: "/topics/ethics" },
    ],
  },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Tile>

export default meta
type Story = StoryObj<typeof meta>

const bylineBox = (root: HTMLElement) =>
  root.querySelector("ul")!.previousElementSibling!.getBoundingClientRect()
const badgesBox = (root: HTMLElement) => root.querySelector("ul")!.getBoundingClientRect()

/** A list row: 4:3 thumbnail, every line clamped to one. */
export const Row: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole("heading", { name: "The Case for a Pragmatic Senate" }),
    ).toBeVisible()
    await expect(canvas.getByRole("link", { name: "Politics" })).toHaveAttribute(
      "href",
      "/topics/politics",
    )
    // The badge row cuts off badges that wrap, never the first line's.
    for (const name of ["Politics", "Ethics"]) {
      const badge = canvas.getByRole("link", { name }).getBoundingClientRect()
      const row = canvas.getByRole("link", { name }).closest("ul")!.getBoundingClientRect()
      await expect(badge.bottom).toBeLessThanOrEqual(row.bottom)
    }
    // With room to spare, the badges sit beside the byline.
    const byline = bylineBox(canvasElement)
    const badges = badgesBox(canvasElement)
    await expect(badges.left).toBeGreaterThanOrEqual(byline.right)
    await expect(badges.top).toBeLessThan(byline.bottom)
  },
}

/** A ranked list, as Most read shows it: the pictures line up whatever the digit. */
export const RankedList: Story = {
  args: { density: "compact", ratio: "square", image: squareImage },
  render: (args) => (
    <TileList className="w-72">
      {[1, 2, 3, 4, 5].map((rank) => (
        <Tile key={rank} {...args} href={`/articles/${rank}`} rank={rank} />
      ))}
    </TileList>
  ),
  play: async ({ canvasElement }) => {
    const lefts = [...canvasElement.querySelectorAll("img")].map(
      (img) => img.getBoundingClientRect().left,
    )
    await expect(lefts).toHaveLength(5)
    await expect(new Set(lefts).size).toBe(1)
  },
}

/** A narrow row: the byline takes the width, so the badges drop to a line of their own. */
export const NarrowRow: Story = {
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const byline = bylineBox(canvasElement)
    const badges = badgesBox(canvasElement)
    await expect(badges.top).toBeGreaterThanOrEqual(byline.bottom)
    await expect(within(canvasElement).getByRole("link", { name: "Politics" })).toBeVisible()
  },
}

/** No picture: the frame stays, with the P mark. */
export const WithoutImage: Story = { args: { image: null } }

/** A topic on /topics: the title a step up. */
export const LargeTitle: Story = {
  args: {
    title: "Philosophy",
    titleSize: "lg",
    byline: undefined,
    badges: undefined,
    meta: "17 articles",
  },
}

/** The aside's Most read: compact, square, ranked. */
export const CompactRanked: Story = {
  args: { density: "compact", ratio: "square", rank: 1, image: squareImage },
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvasElement).toHaveTextContent("1")
    // The rank sits in the gutter, left of the picture, not on it.
    const rank = canvasElement.querySelector("[data-rank]")!.getBoundingClientRect()
    const picture = canvasElement.querySelector("img")!.getBoundingClientRect()
    await expect(rank.right).toBeLessThanOrEqual(picture.left)
    // Compact tiles leave out the summary, byline and badges.
    await expect(canvas.queryByRole("link", { name: "Politics" })).not.toBeInTheDocument()
  },
}

/** A grid: picture on top. */
export const StackedGrid: Story = {
  render: (args) => (
    <TileList columns={2}>
      <Tile {...args} layout="stacked" ratio="video" />
      <Tile {...args} layout="stacked" ratio="video" image={null} title="A second article" />
    </TileList>
  ),
}

/** Under a page's h1 with no section heading between (the Collection Grid block). */
export const AsH2: Story = {
  args: { as: "h2", layout: "stacked", ratio: "video" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("heading", { level: 2 })).toBeVisible()
  },
}
