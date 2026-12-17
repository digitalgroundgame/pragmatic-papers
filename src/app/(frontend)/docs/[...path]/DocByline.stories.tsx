import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { DocByline } from "./DocByline"

const meta = {
  title: "Docs/DocByline",
  component: DocByline,
} satisfies Meta<typeof DocByline>

export default meta
type Story = StoryObj<typeof meta>

/** One of Claude's docs says so, even though readers can't see Claude's account. */
export const Claude: Story = {
  args: { writtenByClaude: true, author: 7 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("By Claude")).toBeInTheDocument()
  },
}

/** A doc an editor took over names them. */
export const Person: Story = {
  args: { writtenByClaude: false, author: { name: "Sam Editor" } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("By Sam Editor")).toBeInTheDocument()
  },
}

/** An author readers can't look up, or none: no byline. */
export const Hidden: Story = {
  args: { writtenByClaude: false, author: 3 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toBeEmptyDOMElement()
  },
}
