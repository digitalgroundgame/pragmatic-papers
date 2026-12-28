import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, within } from "storybook/test"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs"

const meta = {
  title: "UI/Tabs",
  component: Tabs,
  render: (args) => (
    <Tabs {...args} className="space-y-4">
      <TabsList>
        <TabsTrigger value="reading">Reading</TabsTrigger>
        <TabsTrigger value="settings">Settings</TabsTrigger>
      </TabsList>
      <TabsContent value="reading">What you&apos;ve read.</TabsContent>
      <TabsContent value="settings">What you&apos;ve chosen.</TabsContent>
    </Tabs>
  ),
  args: { defaultValue: "reading" },
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await userEvent.click(canvas.getByRole("tab", { name: "Settings" }))
    await expect(canvas.getByRole("tabpanel", { name: "Settings" })).toHaveTextContent(
      "What you've chosen.",
    )
  },
}
