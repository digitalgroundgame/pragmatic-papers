import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { skipA11yRules } from "@/stories/a11y"
import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { MyArticlesList } from "./MyArticlesList"

const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString()

const meta = {
  title: "Admin/Dashboard/My articles",
  component: MyArticlesList,
  decorators: [withPayloadAdminTheme],
  args: { adminRoute: "/admin", articles: [] },
} satisfies Meta<typeof MyArticlesList>

export default meta
type Story = StoryObj<typeof meta>

export const Articles: Story = {
  // Payload's table headings are its light grey (--theme-elevation-400, 2.8:1), as in its own
  // list views. Check again after the Payload 4 upgrade (#1637), whose new tokens may fix it.
  parameters: skipA11yRules("color-contrast"),
  args: {
    articles: [
      {
        id: 1,
        title: "What the jobs report says",
        updatedAt: hoursAgo(2),
        publishedAt: null,
        status: "draft",
      },
      {
        id: 2,
        title: "The Senate math for January",
        updatedAt: hoursAgo(30),
        publishedAt: hoursAgo(28),
        status: "published",
      },
      { id: 3, title: "", updatedAt: hoursAgo(24 * 9), publishedAt: null, status: "draft" },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("row")).toHaveLength(4)
    await expect(canvas.getByRole("link", { name: "Untitled" })).toBeInTheDocument()
  },
}

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "New article" }),
    ).toBeInTheDocument()
  },
}
