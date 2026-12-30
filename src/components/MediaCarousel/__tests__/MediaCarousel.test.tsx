import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { Media } from "@/payload-types"
import { landscapeImage, mediaFixture, squareImage } from "@/stories/fixtures/media"
import { createParagraph, createTextNode, richText } from "@/stories/fixtures/richText"

import { MediaCarousel } from ".."

const captioned = (text: string): Media =>
  mediaFixture({ caption: richText(createParagraph([createTextNode(text)])) as Media["caption"] })

const images = [
  { id: "a", media: captioned("First caption") },
  { id: "b", media: captioned("Second caption") },
  { id: "c", media: squareImage },
]

/** The caption under the carousel, not the hidden one inside its slide. */
const captionBox = (text: string) =>
  screen.getByText(text, { ignore: "figcaption" }).closest(".col-start-1")

describe("MediaCarousel captions", () => {
  it("stacks every caption in one cell and shows only the current slide's", () => {
    const { container } = render(<MediaCarousel images={images} showCaptions />)

    const box = container.querySelector("[aria-live=polite]")
    expect(box).toBeInTheDocument()
    expect(box).toHaveClass("grid")
    // One cell per slide, the captionless one included, so the box keeps the tallest's height.
    expect(box?.children).toHaveLength(images.length)
    expect(captionBox("First caption")).toHaveClass("visible", "opacity-100")
    expect(captionBox("Second caption")).toHaveClass("invisible", "opacity-0")
    // The slide's own caption stays hidden, so nothing shows twice.
    expect(screen.getByText("First caption", { selector: "figcaption" })).toHaveClass("hidden")
  })

  it("shows the caption of the slide it starts on", () => {
    render(<MediaCarousel images={images} showCaptions initialIndex={1} />)
    expect(captionBox("Second caption")).toHaveClass("visible")
    expect(captionBox("First caption")).toHaveClass("invisible")
  })

  it("renders no caption box without showCaptions", () => {
    const { container } = render(<MediaCarousel images={images} />)
    expect(container.querySelector("[aria-live]")).not.toBeInTheDocument()
  })

  it("renders no caption box when no slide has a caption", () => {
    const { container } = render(
      <MediaCarousel
        images={[
          { id: "a", media: landscapeImage },
          { id: "b", media: squareImage },
        ]}
        showCaptions
      />,
    )
    expect(container.querySelector("[aria-live]")).not.toBeInTheDocument()
  })
})
