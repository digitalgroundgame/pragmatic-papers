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

/** A page that fills the screen, as Join does, has its own color right down to the snow. */
export const FullScreenPage: Story = {
  render: (args) => (
    <div className="flex min-h-screen flex-col">
      <main className="grid flex-1">
        <div data-fill-main className="bg-blue-800 p-4 text-white">
          The blue reaches the snow, with no strip of the page between them.
        </div>
      </main>
      <Snowfall {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const main = within(canvasElement).getByRole("main").getBoundingClientRect()
    const pile = document.querySelector("[data-slot=snow-pile]")!.getBoundingClientRect()
    // The snow's lowest dip is 26px down the pile.
    await expect(main.bottom - pile.top).toBeGreaterThanOrEqual(26)
    await expect(pile.height).toBe(36)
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
