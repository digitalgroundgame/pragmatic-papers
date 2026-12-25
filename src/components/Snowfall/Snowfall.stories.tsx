import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { Snowfall } from "."
import { setSnowStopped } from "./snow"
import { SnowToggle } from "./SnowToggle"

const snowfall = () => document.querySelector("[data-slot=snowfall]")

const meta = {
  title: "Components/Snowfall",
  component: Snowfall,
  args: { today: new Date(2026, 11, 25) },
  parameters: isolatedDocs("320px"),
  beforeEach: () => setSnowStopped(false),
  render: (args) => (
    <div>
      <div className="mx-auto flex max-w-xl items-center justify-between p-4 pb-32">
        <p>The snow falls in front of the page and piles up under it. This button stops it.</p>
        <SnowToggle {...args} />
      </div>
      <Snowfall {...args} />
    </div>
  ),
} satisfies Meta<typeof Snowfall>

export default meta
type Story = StoryObj<typeof meta>

export const Falling: Story = {
  play: async () => {
    await expect(snowfall()).toBeInTheDocument()
  },
}

export const Stopped: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Stop the snow" }))
    await expect(snowfall()).not.toBeInTheDocument()
    await expect(canvas.getByRole("button", { name: "Let it snow" })).toBeInTheDocument()
  },
}
