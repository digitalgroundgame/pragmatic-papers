import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { volumeFixture, volumes } from "@/stories/fixtures/docs"

import { VolumesView } from "."

const meta = {
  title: "Components/VolumesView",
  component: VolumesView,
  args: { volumes: volumes.slice(0, 3) },
  decorators: [
    (Story) => (
      <div className="max-w-3xl space-y-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VolumesView>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** A special edition in the list is labelled as one. */
export const WithSpecialEdition: Story = {
  args: {
    volumes: [
      volumes[0]!,
      volumeFixture({
        id: 99,
        volumeNumber: 11,
        slug: "information-warfare",
        title: "Information Warfare",
      }),
      volumes[1]!,
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Special Edition")).toBeInTheDocument()
  },
}
