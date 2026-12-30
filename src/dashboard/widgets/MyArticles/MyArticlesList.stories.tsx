import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { MyArticlesList, MyArticlesLoading } from "./MyArticlesList"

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
      {
        id: 4,
        title: "Court watch, revised",
        updatedAt: hoursAgo(5),
        publishedAt: hoursAgo(72),
        status: "changed",
      },
      { id: 3, title: "", updatedAt: hoursAgo(24 * 9), publishedAt: null, status: "draft" },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("row")).toHaveLength(5)
    await expect(canvas.getByRole("link", { name: "Untitled" })).toBeInTheDocument()
    await expect(canvas.getByText("Changed")).toBeInTheDocument()
  },
}

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "New article" }),
    ).toBeInTheDocument()
  },
}

export const Loading: Story = {
  render: ({ adminRoute }) => <MyArticlesLoading adminRoute={adminRoute} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { name: "My articles" })).toBeInTheDocument()
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument()
  },
}
