import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { DocByline } from "./DocByline"

const meta = {
  title: "Docs/DocByline",
  component: DocByline,
} satisfies Meta<typeof DocByline>

export default meta
type Story = StoryObj<typeof meta>

/** A synced doc is Claude's, even though readers can't see Claude's account. */
export const FromTheRepo: Story = {
  args: { syncedFromRepo: true, author: 7 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("By Claude")).toBeInTheDocument()
  },
}

/** A repo doc written by someone else, by hand or with another tool, names them. */
export const FromTheRepoWrittenBy: Story = {
  args: { syncedFromRepo: true, writtenBy: "Sam Writer", author: 7 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("By Sam Writer")).toBeInTheDocument()
  },
}

/** A doc an editor took over names them. */
export const Person: Story = {
  args: { syncedFromRepo: false, author: { name: "Sam Editor" } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("By Sam Editor")).toBeInTheDocument()
  },
}

/** An author readers can't look up, or none: no byline. */
export const Hidden: Story = {
  args: { syncedFromRepo: false, author: 3 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement).toBeEmptyDOMElement()
  },
}
