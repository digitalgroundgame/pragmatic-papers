import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, waitFor, within } from "storybook/test"

import { FeedHTML } from "@/stories/FeedHTML"
import { timelineBlock } from "@/stories/fixtures/blocks"
import { storyFeedContext } from "@/stories/fixtures/feedContext"

import { TimelineBlock } from "./Component"
import { timelineToHTML } from "./converters"

const meta = {
  title: "Blocks/Timeline",
  component: TimelineBlock,
  args: timelineBlock,
} satisfies Meta<typeof TimelineBlock>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole("heading", { level: 3, name: "How the district map changed" }),
    ).toBeInTheDocument()
    for (const title of [
      "Commission draws the first map",
      "Legislature adopts its own",
      "State court strikes it down",
      "A court-drawn map takes effect",
    ]) {
      await expect(canvas.getByText(title)).toBeInTheDocument()
    }
    // The events are an ordered list, oldest first.
    const items = within(canvas.getByRole("list")).getAllByRole("listitem")
    await expect(items).toHaveLength(4)
    await expect(items[0]).toHaveTextContent("November 4, 2021")
    // Two events carry an avatar; the others lay out without one.
    await expect(canvas.getAllByRole("img", { name: "Portrait of a writer" })).toHaveLength(2)
    // Only the event with a citation turned on links out, named from its visible label first.
    await expect(canvas.getByRole("link")).toHaveAttribute("href", "https://example.com/bill")
    await expect(canvas.getByRole("link")).toHaveAccessibleName(
      "[1], citation for February 17, 2022",
    )
  },
}

export const Untitled: Story = {
  args: { title: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("heading")).not.toBeInTheDocument()
    await expect(canvas.getByText("Commission draws the first map")).toBeInTheDocument()
  },
}

/**
 * From `md` the events alternate sides of the rail: each one's dot sits in the middle
 * column, the first event's text ends before it and the second's starts after it.
 */
export const Desktop: Story = {
  globals: { viewport: { value: "desktop" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvasElement.clientWidth).toBeGreaterThanOrEqual(768))
    const [first, second] = within(canvas.getByRole("list")).getAllByRole("listitem")
    const box = (item: HTMLElement | undefined, text: string) =>
      within(item!).getByText(text).getBoundingClientRect()
    const dot = (item: HTMLElement | undefined) =>
      item!.querySelector("[aria-hidden]")!.getBoundingClientRect()
    await expect(box(first, "Commission draws the first map").right).toBeLessThan(dot(first).left)
    await expect(box(second, "Legislature adopts its own").left).toBeGreaterThan(dot(second).right)
    // Both dots sit on the same rail.
    await expect(dot(first).left).toBe(dot(second).left)
  },
}

/**
 * In an article the block sits inside RichText's `prose`, whose list rules would otherwise
 * add margins and an indent to the list and its items, pushing the rail off centre.
 */
export const InArticle: Story = {
  decorators: [
    (Story) => (
      <div className="prose prose-lg md:prose-xl max-w-none">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const list = within(canvasElement).getByRole("list")
    const items = within(list).getAllByRole("listitem")
    for (const el of [list, ...items]) {
      const style = getComputedStyle(el)
      await expect(style.marginTop).toBe("0px")
      await expect(style.marginBottom).toBe("0px")
      await expect(style.paddingInlineStart).toBe("0px")
    }
    const rail = list.getBoundingClientRect()
    const dot = items[0]!.querySelector("[aria-hidden]")!.getBoundingClientRect()
    await expect(Math.abs(dot.left + dot.width / 2 - (rail.left + rail.width / 2))).toBeLessThan(1)
  },
}

/** Below `md` every event sits to the right of one rail. */
export const Mobile: Story = {
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() => expect(canvasElement.clientWidth).toBeLessThan(768))
    for (const item of within(canvas.getByRole("list")).getAllByRole("listitem")) {
      const dot = item.querySelector("[aria-hidden]")!.getBoundingClientRect()
      const date = within(item)
        .getByText(/\d{4}$/)
        .getBoundingClientRect()
      await expect(date.left).toBeGreaterThan(dot.right)
    }
  },
}

/** A citation saved with its toggle off stays hidden, even with a link filled in. */
export const CitationTurnedOff: Story = {
  args: {
    title: null,
    events: [
      {
        date: "2022-02-17T12:00:00.000Z",
        title: "Legislature adopts its own",
        description: "Lawmakers pass a map splitting the county into four districts.",
        enableCitation: false,
        citation: { type: "custom", url: "https://example.com/bill", label: "[1]" },
      },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("link")).not.toBeInTheDocument()
  },
}

/** The timeline in the feeds: a heading and a list of dated events linking to their sources. */
export const Feed: Story = {
  render: (args) => <FeedHTML html={timelineToHTML(args, storyFeedContext())} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4)
    // Formatted the same way as on the page.
    await expect(canvas.getByText("November 4, 2021")).toBeInTheDocument()
    await expect(canvas.getByRole("link", { name: "[source]" })).toHaveAttribute(
      "href",
      "https://example.com/bill",
    )
  },
}
