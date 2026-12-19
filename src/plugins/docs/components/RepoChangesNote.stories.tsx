import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { RepoChangesNote } from "./RepoChangesNote"

const meta = {
  title: "Admin/Docs/Repo updates",
  component: RepoChangesNote,
  decorators: [withPayloadAdminTheme],
  args: {
    since: "2026-12-27T08:00:00.000Z",
    diff: [
      "@@ -12,3 +12,4 @@",
      " ## Editing",
      " ",
      "-Press Hide beside a post.",
      "+Open **Site → Header → Ticker**, then press Hide beside the post.",
    ].join("\n"),
    onDismiss: fn(),
  },
} satisfies Meta<typeof RepoChangesNote>

export default meta
type Story = StoryObj<typeof meta>

/** A taken-over doc whose repo copy changed: the diff, and Dismiss once it's worked in. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { name: "Repo updates" })).toBeInTheDocument()
    await expect(canvas.getByText(/first seen December 27, 2026/)).toBeInTheDocument()
    await expect(canvas.getByText(/then press Hide beside the post/)).toHaveClass(
      "doc-diff__line--added",
    )
    await userEvent.click(canvas.getByRole("button", { name: "Dismiss" }))
    await expect(args.onDismiss).toHaveBeenCalledOnce()
  },
}

/** The dismissal failed. */
export const DismissFailed: Story = {
  args: { error: "Couldn't dismiss the changes. Try again." },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent("Try again")
  },
}

/** While the dismissal is on its way. */
export const Dismissing: Story = {
  args: { busy: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("button", { name: "Dismissing…" })).toBeDisabled()
  },
}
