import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, screen, userEvent, waitFor, within } from "storybook/test"

import {
  landscapeImage,
  mediaFixture,
  portraitImage,
  squareImage,
  wideImage,
} from "@/stories/fixtures/media"
import {
  createLinkNode,
  createParagraph,
  createTextNode,
  richText,
} from "@/stories/fixtures/richText"

import { MediaCarousel } from "."

const images = [landscapeImage, squareImage, portraitImage, wideImage].map((media, i) => ({
  id: `img-${i}`,
  media,
}))

const meta = {
  title: "Components/MediaCarousel",
  component: MediaCarousel,
  args: { images },
  decorators: [
    (Story) => (
      <div className="container max-w-3xl py-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MediaCarousel>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Every slide's image fits inside the slide's 16:9 box, centred, whatever its
 * shape: nothing spills past the bottom, and a wide image isn't pinned to the top.
 */
async function expectImagesFitSlides(canvasElement: HTMLElement) {
  const slides = within(canvasElement).getAllByRole("group")
  for (const slide of slides) {
    const img = within(slide).getByRole("img") as HTMLImageElement
    const style = getComputedStyle(slide)
    const box = slide.getBoundingClientRect()
    const left = box.left + parseFloat(style.paddingLeft)
    const top = box.top + parseFloat(style.paddingTop)
    const right = box.right - parseFloat(style.paddingRight)
    const bottom = box.bottom - parseFloat(style.paddingBottom)
    const rect = img.getBoundingClientRect()
    const name = img.alt
    // Allow a pixel for sub-pixel rounding.
    await expect(rect.width, `${name} has a width`).toBeGreaterThan(0)
    await expect(rect.top, `${name} top`).toBeGreaterThanOrEqual(top - 1)
    await expect(rect.bottom, `${name} bottom`).toBeLessThanOrEqual(bottom + 1)
    await expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(left - 1)
    await expect(rect.right, `${name} right`).toBeLessThanOrEqual(right + 1)
    await expect(Math.abs(rect.top + rect.bottom - top - bottom), `${name} centred`).toBeLessThan(2)
    await expect(Math.abs(rect.left + rect.right - left - right), `${name} centred`).toBeLessThan(2)
  }
}

/** The prev/next arrows sit inside the carousel's box, at every width. */
async function expectArrowsInsideCarousel(canvasElement: HTMLElement) {
  const carousel = within(canvasElement).getByRole("region")
  const box = carousel.getBoundingClientRect()
  for (const name of ["Previous slide", "Next slide"]) {
    const rect = within(carousel).getByRole("button", { name }).getBoundingClientRect()
    await expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(box.left)
    await expect(rect.right, `${name} right`).toBeLessThanOrEqual(box.right)
  }
}

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expectImagesFitSlides(canvasElement)
    await expectArrowsInsideCarousel(canvasElement)
  },
}

export const StartsOnThird: Story = {
  args: { initialIndex: 2 },
  play: async ({ canvasElement }) => {
    await expectImagesFitSlides(canvasElement)
  },
}

const captionedLandscape = mediaFixture({
  caption: richText(
    createParagraph([
      createTextNode("The ridge above town. Photo: "),
      createLinkNode("County Archive", "https://example.com/archive"),
    ]),
  ),
})

export const WithLightbox: Story = {
  args: { enableModal: true, images: [{ id: "captioned", media: captionedLandscape }, ...images] },
  play: async ({ canvasElement }) => {
    await expectImagesFitSlides(canvasElement)

    const slides = within(canvasElement).getAllByRole("group")
    const trigger = within(slides[0]!).getByRole("button")
    // The slide hides its caption; the trigger holds only the image.
    await expect(within(trigger).getByRole("img")).toHaveAttribute("alt", captionedLandscape.alt)
    await expect(within(trigger).queryByRole("link")).not.toBeInTheDocument()

    await userEvent.click(trigger)
    const dialog = await screen.findByRole("dialog")
    await expect(within(dialog).getByRole("img")).toHaveAttribute("alt", captionedLandscape.alt)
    // The dialog fades in, so wait for its caption to become visible.
    await waitFor(() =>
      expect(within(dialog).getByRole("link", { name: "County Archive" })).toBeVisible(),
    )
  },
}

const { id: _squareId, ...square } = squareImage
const longCaptionedSquare = mediaFixture({
  ...square,
  caption: richText(
    createParagraph([
      createTextNode(
        "A caption long enough to wrap onto several lines at this width, so that moving to and " +
          "from it would shift everything below the carousel if the caption box followed each " +
          "caption's own height rather than keeping the tallest.",
      ),
    ]),
  ),
})

/**
 * With `showCaptions`, the current slide's caption shows under the carousel, cross-fading as the
 * slides change, and the box below keeps the longest caption's height so the page doesn't move.
 * A slide without a caption leaves the box empty.
 */
export const WithCaptions: Story = {
  args: {
    showCaptions: true,
    enableModal: true,
    images: [
      { id: "short", media: captionedLandscape },
      { id: "long", media: longCaptionedSquare },
      ...images,
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = canvasElement.querySelector("[aria-live=polite]")!
    const height = box.getBoundingClientRect().height
    await expect(height).toBeGreaterThan(0)
    await expect(
      within(box as HTMLElement).getByRole("link", { name: "County Archive" }),
    ).toBeVisible()

    const next = canvas.getByRole("button", { name: "Next slide" })
    await waitFor(() => expect(next).toBeEnabled())
    for (let slide = 1; slide < 4; slide++) {
      await userEvent.click(next)
      await waitFor(() =>
        expect(canvas.getByRole("button", { name: `Go to slide ${slide + 1}` })).toHaveClass(
          "bg-primary",
        ),
      )
      await expect(box.getBoundingClientRect().height).toBe(height)
    }
    // Only the current caption reaches the accessibility tree.
    await waitFor(() =>
      expect(within(box as HTMLElement).queryByRole("link")).not.toBeInTheDocument(),
    )
  },
}
