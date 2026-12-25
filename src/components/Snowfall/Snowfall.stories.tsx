import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { Snowfall } from "."
import { SnowPile } from "./SnowPile"
import { setSnowStopped } from "./snow"
import { SnowToggle } from "./SnowToggle"

const snowfall = () => document.querySelector("[data-slot=snowfall]")
const pile = () => document.querySelector<HTMLElement>("[data-slot=snow-pile]")

const meta = {
  title: "Components/Snowfall",
  component: Snowfall,
  args: { today: new Date(2026, 11, 25) },
  parameters: isolatedDocs("320px"),
  beforeEach: () => setSnowStopped(false),
  render: (args) => (
    <div>
      <p className="mx-auto max-w-xl p-4 pb-16">The snow falls in front of the page.</p>
      <Snowfall {...args} />
      <div className="relative py-2 has-data-[slot=snow-pile]:z-50">
        <SnowPile {...args} />
        <div className="mx-auto flex max-w-xl items-center justify-between border-t p-4">
          <p>It lands on the footer, and this button stops it.</p>
          <SnowToggle {...args} />
        </div>
      </div>
    </div>
  ),
} satisfies Meta<typeof Snowfall>

export default meta
type Story = StoryObj<typeof meta>

export const Falling: Story = {
  play: async () => {
    await expect(snowfall()).toBeInTheDocument()
    // Behind the footer's text, in front of the flakes.
    await expect(getComputedStyle(pile()!.parentElement!).zIndex).toBe("50")
  },
}

export const Stopped: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Stop the snow" }))
    await expect(snowfall()).not.toBeInTheDocument()
    await expect(pile()).not.toBeInTheDocument()
    await expect(canvas.getByRole("button", { name: "Let it snow" })).toBeInTheDocument()
  },
}
