import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { AdminFeatureTabs } from "."

const collection = (slug: string, plural: string) => ({ config: { slug, labels: { plural } } })
const collections = {
  comments: collection("comments", "Comments"),
  "comment-violations": collection("comment-violations", "Violations"),
}

const meta = {
  title: "Admin/AdminFeatureTabs",
  component: AdminFeatureTabs,
  decorators: [withPayloadAdminTheme],
  args: {
    feature: ["comments", "comment-violations"],
    collectionConfig: collections["comment-violations"].config as never,
    payload: { config: { routes: { admin: "/admin" } }, collections } as never,
  },
} satisfies Meta<typeof AdminFeatureTabs>

export default meta
type Story = StoryObj<typeof meta>

export const SecondTab: Story = {
  play: async ({ canvasElement }) => {
    const tabs = within(within(canvasElement).getByRole("navigation", { name: "Comments" }))
    const comments = tabs.getByRole("link", { name: "Comments" })
    await expect(comments).toHaveAttribute("href", "/admin/collections/comments")
    await expect(comments).not.toHaveAttribute("aria-current")
    await expect(tabs.getByRole("link", { name: "Violations" })).toHaveAttribute(
      "aria-current",
      "page",
    )
  },
}
