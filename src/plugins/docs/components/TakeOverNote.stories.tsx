import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { TakeOverNote } from "./TakeOverNote"

const meta = {
  title: "Admin/Docs/Take over",
  component: TakeOverNote,
  decorators: [withPayloadAdminTheme],
  args: { canTakeOver: true, onTakeOver: fn() },
} satisfies Meta<typeof TakeOverNote>

export default meta
type Story = StoryObj<typeof meta>

/** An editor on one of Claude's docs, with the button that makes it theirs. */
export const Editor: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("Written by Claude")).toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Take over" }))
    await expect(args.onTakeOver).toHaveBeenCalledOnce()
  },
}

/** A writer can read it, but only an editor can take it over. */
export const Writer: Story = {
  args: { canTakeOver: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument()
    await expect(canvas.getByText(/An editor can take it over/)).toBeInTheDocument()
  },
}

/** While the request is out, and after it fails. */
export const Failed: Story = {
  args: { busy: false, error: "Only editors can take over a doc." },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("alert")).toHaveTextContent("Only editors can take over a doc.")
  },
}

export const Busy: Story = {
  args: { busy: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("button", { name: "Taking over…" })).toBeDisabled()
  },
}
