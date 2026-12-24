import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import React from "react"
import { expect, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { BlockBoundary } from "."

function Broken(): React.ReactNode {
  throw new Error("This block always throws")
}

/** Shown in place of a map, a chart or the comments when one crashes in the browser. */
const meta = {
  title: "Components/BlockBoundary",
  component: BlockBoundary,
  args: { what: "This map" },
  render: (args) => (
    <>
      <p>The text before it.</p>
      <BlockBoundary {...args}>
        <Broken />
      </BlockBoundary>
      <p>The text after it.</p>
    </>
  ),
} satisfies Meta<typeof BlockBoundary>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("alert")).toHaveTextContent("This map couldn't load.")
    await expect(canvas.getByText("The text after it.")).toBeVisible()
  },
}

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: isolatedDocs("260px"),
}
