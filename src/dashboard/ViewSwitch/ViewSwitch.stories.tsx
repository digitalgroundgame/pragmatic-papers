import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { ViewSwitchControl } from "./ViewSwitchControl"

const meta = {
  title: "Admin/Dashboard/View switch",
  component: ViewSwitchControl,
  decorators: [withPayloadAdminTheme],
  args: { view: "role", saving: false, onSwitch: fn() },
} satisfies Meta<typeof ViewSwitchControl>

export default meta
type Story = StoryObj<typeof meta>

export const RoleDashboard: Story = {
  play: async ({ args, canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "Switch to classic view" })
    await userEvent.click(button)
    await expect(args.onSwitch).toHaveBeenCalledOnce()
  },
}

export const Classic: Story = {
  args: { view: "classic" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button", { name: "Back to my dashboard" }),
    ).toBeEnabled()
  },
}

export const Saving: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("button")).toBeDisabled()
  },
  args: { saving: true },
}
