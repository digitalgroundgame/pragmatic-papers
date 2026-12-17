import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { AsideSourceNote } from "./AsideSourceNote"

const meta = {
  title: "Admin/Topics/Aside source",
  component: AsideSourceNote,
  decorators: [withPayloadAdminTheme],
  args: {
    custom: false,
    from: "page",
    pageHref: "/admin/collections/pages/1",
    panels: [
      { source: "mostRead", title: null, name: "Most read this week" },
      { source: "topics", title: "Sections", name: "Sections" },
    ],
    onCustomize: fn(),
    onRevert: fn(),
  },
} satisfies Meta<typeof AsideSourceNote>

export default meta
type Story = StoryObj<typeof meta>

/** A topic showing the Topics page's panels, with the button that gives it its own. */
export const Inherited: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Topics page" })).toHaveAttribute(
      "href",
      "/admin/collections/pages/1",
    )
    await expect(canvas.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Most read this week",
      "Sections",
    ])
    await userEvent.click(canvas.getByRole("button", { name: "Customize this topic's panels" }))
    await expect(args.onCustomize).toHaveBeenCalledOnce()
  },
}

/** The Topics page's template is empty, so the topic shows none. */
export const InheritsNone: Story = {
  args: { panels: [] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/which has none/)).toBeInTheDocument()
  },
}

/** Before the Topics page is published, the code's usual panels. */
export const UntilPublished: Story = {
  args: { from: "defaults", pageHref: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText(/Until the Topics page is published/)).toBeInTheDocument()
    await expect(canvas.queryByRole("link")).not.toBeInTheDocument()
  },
}

/** A topic with its own panels, and the way back. */
export const Customized: Story = {
  args: { custom: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Use the Topics page's panels" }))
    await expect(args.onRevert).toHaveBeenCalledOnce()
    await expect(canvas.queryByRole("list")).not.toBeInTheDocument()
  },
}
