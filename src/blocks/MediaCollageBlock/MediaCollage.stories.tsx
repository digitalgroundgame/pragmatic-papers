import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, screen, userEvent, waitFor, within } from "storybook/test"

import { FeedHTML } from "@/stories/FeedHTML"
import { captionedImage, mediaCollageBlock } from "@/stories/fixtures/blocks"
import { storyFeedContext } from "@/stories/fixtures/feedContext"
import { mediaFixture, squareImage } from "@/stories/fixtures/media"
import { createParagraph, createTextNode, richText } from "@/stories/fixtures/richText"
import { inArticle } from "@/stories/inArticle"

import { MediaCollageBlock } from "./component"
import { mediaCollageToHTML } from "./converters"

// The first image carries a short caption with a link, the second a long one; the rest have none.
const captionedLandscape = captionedImage
const LONG_CAPTION =
  "The writer at her desk in the old newsroom, the week the paper moved its presses out of " +
  "town. Every drawer in the building was emptied into boxes that still sit in the county " +
  "archive, unlabelled, where a volunteer found this print among letters from readers."
const { id: _squareId, ...square } = squareImage
const longCaptioned = mediaFixture({
  ...square,
  caption: richText(createParagraph([createTextNode(LONG_CAPTION)])),
})
const images = mediaCollageBlock.images!.map((image, i) =>
  i === 1 ? { ...image, media: longCaptioned } : image,
)

const meta = {
  title: "Blocks/MediaCollage",
  component: MediaCollageBlock,
  args: { ...mediaCollageBlock, images },
  argTypes: {
    layout: { control: "inline-radio", options: ["grid", "carousel"] },
  },
  decorators: [
    (Story) => (
      <div className="container max-w-3xl py-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MediaCollageBlock>

export default meta
type Story = StoryObj<typeof meta>

export const Grid: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const triggers = canvas.getAllByRole("button")
    await expect(triggers).toHaveLength(images.length)
    // Each image's caption shows under it, outside the trigger.
    await expect(canvas.getByRole("link", { name: "County Archive" })).toBeVisible()
    await expect(canvas.getByText(LONG_CAPTION)).toBeVisible()
    for (const trigger of triggers) {
      await expect(within(trigger).queryByRole("link")).not.toBeInTheDocument()
      await expect(within(trigger).queryByText(LONG_CAPTION)).not.toBeInTheDocument()
    }
    const [first, second] = canvas.getAllByRole("figure")
    await expect(within(first!).getByRole("link", { name: "County Archive" })).toBeVisible()
    await expect(within(second!).getByText(LONG_CAPTION)).toBeVisible()

    await userEvent.click(triggers[0]!)
    const dialog = await screen.findByRole("dialog")
    await expect(within(dialog).getByRole("img")).toHaveAttribute("alt", captionedLandscape.alt)
    // The dialog fades in, so wait for its caption to become visible.
    await waitFor(() =>
      expect(within(dialog).getByRole("link", { name: "County Archive" })).toBeVisible(),
    )
  },
}

/** Inside an article's rich text, whose `prose` styles reach into the block. */
export const InArticle: Story = {
  args: Grid.args,
  decorators: [inArticle],
}

/** The collage in the feeds: one figure per image, in order, which readers lay out themselves. */
export const Feed: Story = {
  render: (args) => <FeedHTML html={mediaCollageToHTML(args, storyFeedContext())} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("figure")).toHaveLength(images.length)
    await expect(canvas.getByRole("link", { name: "County Archive" })).toBeVisible()
  },
}

export const OddCount: Story = {
  args: { images: images.slice(0, 3) },
}

/**
 * The current slide's caption shows under the carousel. Going from the short caption to the long
 * one, and on to a slide with none, leaves the page where it was: the caption box keeps the
 * longest caption's height.
 */
export const Carousel: Story = {
  args: { layout: "carousel" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const second = await canvas.findByRole("button", { name: "Go to slide 2" })
    const shortCaption = canvas.getByRole("link", { name: "County Archive" })
    const longCaption = canvas.getByText(LONG_CAPTION, { ignore: "figcaption" })
    await expect(shortCaption).toBeVisible()
    await expect(longCaption).not.toBeVisible()

    const box = canvasElement.querySelector("[aria-live=polite]")!
    const height = box.getBoundingClientRect().height
    await expect(height).toBeGreaterThan(0)

    // Next stays disabled until the carousel has measured its slides.
    const next = canvas.getByRole("button", { name: "Next slide" })
    await waitFor(() => expect(next).toBeEnabled())
    await userEvent.click(next)
    await waitFor(() => expect(second).toHaveClass("bg-primary"))
    await waitFor(() => expect(longCaption).toBeVisible())
    await waitFor(() => expect(shortCaption).not.toBeVisible())
    await expect(box.getBoundingClientRect().height).toBe(height)

    await userEvent.click(next)
    await waitFor(() => expect(longCaption).not.toBeVisible())
    await expect(box.getBoundingClientRect().height).toBe(height)
  },
}
