import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { Snowfall } from "."
import { setSnowStopped } from "./snow"
import { SnowToggle } from "./SnowToggle"

const snowfall = () => document.querySelector("[data-slot=snowfall]")
const pileBottom = () =>
  Math.round(document.querySelector("[data-slot=snow-pile]")!.getBoundingClientRect().bottom)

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

/** On a page taller than the screen, the pile stays in view and rests below the last content. */
export const LongPage: Story = {
  render: (args) => (
    <div>
      <div className="flex h-[200vh] flex-col justify-between p-4">
        <p>The pile stays at the bottom of the screen while this page scrolls.</p>
        <p data-testid="last-line" className="pb-4">
          At the end of the page, it sits below this line.
        </p>
      </div>
      <Snowfall {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    window.scrollTo({ top: 0, behavior: "instant" })
    await expect(pileBottom()).toBe(window.innerHeight)

    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })
    const lastLine = within(canvasElement).getByTestId("last-line").getBoundingClientRect()
    const pile = document.querySelector("[data-slot=snow-pile]")!.getBoundingClientRect()
    await expect(pile.top).toBeGreaterThanOrEqual(lastLine.bottom - 16)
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
