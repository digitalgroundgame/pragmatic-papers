import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { FeedHTML } from "@/stories/FeedHTML"
import { footnoteBlock, footnotes } from "@/stories/fixtures/blocks"
import { storyFeedContext } from "@/stories/fixtures/feedContext"

import { FootnoteBlock } from "./Component"
import { footnotesToHTML, footnoteToHTML } from "./converters"

const meta = {
  title: "Blocks/Footnote",
  component: FootnoteBlock,
  args: footnoteBlock,
  render: (args) => (
    <>
      <p className="max-w-prose font-serif text-lg">
        Only 11 percent of registered voters cast a ballot
        <FootnoteBlock {...args} /> in the special election.
      </p>
      <ol className="mt-8 text-sm">
        <li id={`footnote-${args.index}`} value={args.index ?? undefined}>
          {args.note}
        </li>
      </ol>
    </>
  ),
} satisfies Meta<typeof FootnoteBlock>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const link = within(canvasElement).getByRole("link", { name: `Footnote ${args.index}` })
    await expect(link).toHaveAttribute("href", `#footnote-${args.index}`)
    await expect(link).toHaveAccessibleDescription(args.note!)
  },
}

/**
 * Footnotes in the feeds: a plain `[n]` marker, and the article's notes listed
 * in order after its content. No anchors, which feed readers and Substack drop.
 */
export const Feed: Story = {
  render: (args) => (
    <FeedHTML
      html={[
        `<p>Only 11 percent of registered voters cast a ballot${footnoteToHTML(args)} in the special election.</p>`,
        footnotesToHTML(footnotes, storyFeedContext()),
      ].join("")}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("[3]")).toBeInTheDocument()
    await expect(canvas.getByRole("heading", { name: "Notes" })).toBeInTheDocument()
    await expect(canvas.getByRole("link", { name: "County Clerk" })).toHaveAttribute(
      "href",
      "https://example.com/certified-results",
    )
  },
}

/**
 * The Settings global's "Footnote markers" (the layout puts it on <body>): square
 * brackets, the default, parentheses, or the number alone.
 */
export const Markers: Story = {
  render: (args) => (
    <div className="space-y-2 font-serif text-lg">
      {(["brackets", "parens", "number"] as const).map((markers) => (
        <p key={markers} data-footnote-markers={markers} data-testid={markers}>
          {markers}: a ballot
          <FootnoteBlock {...args} /> cast.
        </p>
      ))}
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const link = (markers: string) =>
      within(within(canvasElement).getByTestId(markers)).getByRole("link")
    const drawn = (markers: string, pseudo: "::before" | "::after") =>
      getComputedStyle(link(markers), pseudo).content
    await expect(drawn("brackets", "::before")).toBe('"["')
    await expect(drawn("brackets", "::after")).toBe('"]"')
    await expect(drawn("parens", "::before")).toBe('"("')
    await expect(drawn("number", "::before")).toBe("none")
    await expect(link("number")).toHaveTextContent(String(args.index))
  },
}

/** A source cited again gets its own anchor, lettered like its link back from the list. */
export const RepeatCitation: Story = {
  args: { citationId: "footnote-ref-3b" },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("sup")).toHaveAttribute("id", "footnote-ref-3b")
  },
}
