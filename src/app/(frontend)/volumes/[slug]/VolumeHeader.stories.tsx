import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { PageShell } from "@/components/PageShell"
import { volumeFixture } from "@/stories/fixtures/docs"

import { VolumeHeader } from "./VolumeHeader"

const meta = {
  title: "Pages/Volume/VolumeHeader",
  component: VolumeHeader,
  args: { volume: volumeFixture({ volumeNumber: 56, title: "The Aftermath of a Blue Tsunami" }) },
  decorators: [
    (Story) => (
      <PageShell as="div">
        <Story />
      </PageShell>
    ),
  ],
} satisfies Meta<typeof VolumeHeader>

export default meta
type Story = StoryObj<typeof meta>

/** The number as the eyebrow, the title as the heading. */
export const WithTitle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const heading = canvas.getByRole("heading", { level: 1 })
    await expect(heading).toHaveTextContent("The Aftermath of a Blue Tsunami")
    await expect(heading).toHaveClass("text-5xl", "md:text-6xl")
    await expect(canvas.getByText("Volume LVI")).toBeInTheDocument()
  },
}

/** A title that starts with the volume's number isn't made to say it twice. */
export const TitleRepeatsTheNumber: Story = {
  args: {
    volume: volumeFixture({ volumeNumber: 55, title: "Volume LV: 8 days after the Election" }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(
      /^8 days after the Election$/,
    )
    await expect(canvas.getAllByText(/Volume LV/)).toHaveLength(1)
  },
}

/** An older volume's list of its stories, as editors titled them. */
export const LongTitle: Story = {
  args: {
    volume: volumeFixture({
      volumeNumber: 1,
      title:
        "Ukraine • Trump's Executive Orders • Tariffs • The Senate Map • Housing • Courts • Turnout",
    }),
  },
}

/** No title of its own: the number is the heading, with no eyebrow over it. */
export const WithoutTitle: Story = {
  args: { volume: volumeFixture({ volumeNumber: 3, title: "Volume III" }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(/^Volume III$/)
    await expect(canvas.getAllByText(/Volume III/)).toHaveLength(1)
  },
}

/** A special edition is labelled as one, not by the number it shares with the volume before it. */
export const SpecialEdition: Story = {
  args: {
    volume: volumeFixture({
      volumeNumber: 26,
      slug: "information-warfare",
      title: "Pragmatic Papers Special Edition - Information Warfare",
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Information Warfare")
    await expect(canvas.getByText("Special Edition")).toBeInTheDocument()
    await expect(canvas.queryByText("Volume XXVI")).not.toBeInTheDocument()
  },
}
