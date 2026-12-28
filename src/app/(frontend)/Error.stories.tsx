import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import PageError from "./error"

/** What a page that fails to render shows, between the header and the footer. */
const meta = {
  title: "Layout/PageError",
  component: PageError,
  args: { error: new Error("The page's query failed"), retry: fn() },
} satisfies Meta<typeof PageError>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/")
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }))
    await expect(args.retry).toHaveBeenCalledOnce()
  },
}

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: isolatedDocs("500px"),
}
