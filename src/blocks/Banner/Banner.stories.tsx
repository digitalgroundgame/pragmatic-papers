import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { FeedHTML } from "@/stories/FeedHTML"
import { bannerBlock } from "@/stories/fixtures/blocks"
import { storyFeedContext } from "@/stories/fixtures/feedContext"
import { inArticle } from "@/stories/inArticle"

import { BannerBlock } from "./Component"
import { bannerToHTML } from "./converters"

const meta = {
  title: "Blocks/Banner",
  component: BannerBlock,
  args: bannerBlock,
  argTypes: {
    style: { control: "inline-radio", options: ["info", "warning", "error", "success"] },
  },
} satisfies Meta<typeof BannerBlock>

export default meta
type Story = StoryObj<typeof meta>

/** The banner carries the editor's text, bold run included, tinted for its style. */
const expectBanner =
  (tint: string): Story["play"] =>
  async ({ canvasElement }) => {
    const bold = await within(canvasElement).findByText("Correction:", { exact: false })
    await expect(bold.tagName).toBe("STRONG")
    const banner = canvasElement.querySelector(".payload-richtext")
    await expect(banner).toHaveTextContent("misstated the turnout in 2022")
    await expect(banner).toHaveClass(tint)
  }

export const Info: Story = {
  play: expectBanner("bg-card"),
}

export const Warning: Story = {
  args: { style: "warning" },
  play: expectBanner("border-warning"),
}

export const Error: Story = {
  args: { style: "error" },
  play: expectBanner("border-error"),
}

export const Success: Story = {
  args: { style: "success" },
  play: expectBanner("border-success"),
}

/** Inside an article's rich text, whose `prose` styles reach into the block. */
export const InArticle: Story = {
  args: Info.args,
  decorators: [inArticle],
}

/** The banner in the RSS and Substack feeds: a plain blockquote. */
export const Feed: Story = {
  render: (args) => <FeedHTML html={bannerToHTML(args, storyFeedContext())} />,
  play: async ({ canvasElement }) => {
    const quote = canvasElement.querySelector("blockquote")
    await expect(quote).toBeInTheDocument()
    await expect(within(quote!).getByText(/misstated the turnout/)).toBeInTheDocument()
  },
}
