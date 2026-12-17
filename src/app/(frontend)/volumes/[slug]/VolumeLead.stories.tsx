import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { Byline } from "@/components/Authors/Byline"
import { toBylineAuthor } from "@/components/Authors/BylineAuthor"
import { authors, volumeFixture } from "@/stories/fixtures/docs"
import { portraitImage } from "@/stories/fixtures/media"

import { VolumeHeader } from "./VolumeHeader"
import { VolumeLead } from "./VolumeLead"

const volume = volumeFixture({ volumeNumber: 43, title: "The Price of the Bleeding Edge" })

const meta = {
  title: "Pages/Volume/VolumeLead",
  component: VolumeLead,
  args: {
    cover: portraitImage,
    children: (
      <>
        <VolumeHeader volume={volume} />
        <Byline authors={[toBylineAuthor(authors[0]!)]} />
      </>
    ),
  },
  decorators: [
    (Story) => (
      <div className="container py-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VolumeLead>

export default meta
type Story = StoryObj<typeof meta>

/** Like a magazine: the cover on the left, the heading beside it at the cover's foot. */
export const WithCover: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const cover = canvas.getByRole("img", { name: portraitImage.alt! })
    const heading = canvas.getByRole("heading", { level: 1 })
    await expect(cover.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    // The byline sits beside the cover, with the heading.
    await expect(heading.closest("div")).toContainElement(
      canvasElement.querySelector<HTMLElement>("[data-slot=byline]"),
    )
    await expect(canvasElement.querySelector("[data-slot=volume-lead]")).toHaveClass(
      "md:grid-cols-2",
      "md:items-end",
    )
  },
}

/** A volume with no cover keeps one column. */
export const WithoutCover: Story = {
  args: { cover: null },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("img")).not.toBeInTheDocument()
    await expect(canvasElement.querySelector("[data-slot=volume-lead]")).not.toHaveClass("grid")
  },
}
