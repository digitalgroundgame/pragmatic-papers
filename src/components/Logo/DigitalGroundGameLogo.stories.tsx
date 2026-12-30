import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { DigitalGroundGameLogo, DigitalGroundGamePattern } from "./DigitalGroundGameLogo"

const meta = {
  title: "Components/Logo/DigitalGroundGameLogo",
  component: DigitalGroundGameLogo,
  args: { className: "w-72" },
} satisfies Meta<typeof DigitalGroundGameLogo>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", { name: "Digital Ground Game" }),
    ).toBeVisible()
  },
}

export const Pattern: Story = {
  render: () => <DigitalGroundGamePattern id="story-pattern" className="h-80 w-full opacity-20" />,
}
