import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { landscapeImage } from "@/stories/fixtures/media"
import { createHeadingNode, createParagraph, createRichText } from "@/utilities/lexical"

import { PageShell } from "."
import { SitePageHeader } from "./SitePageHeader"

const meta = {
  title: "Components/PageShell/SitePageHeader",
  component: SitePageHeader,
  args: { title: "Topics", description: "Browse all topics" },
  decorators: [
    (Story) => (
      <PageShell as="div">
        <Story />
      </PageShell>
    ),
  ],
} satisfies Meta<typeof SitePageHeader>

export default meta
type Story = StoryObj<typeof meta>

/** The route's own title and line, while its site page isn't published. */
export const BeforeThePage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Topics")
    await expect(canvas.getByText("Browse all topics")).toBeInTheDocument()
  },
}

/** The page's hero text, which editors own: its h1 and introduction. */
export const FromThePage: Story = {
  args: {
    hero: {
      type: "pageHero",
      richText: createRichText([
        createHeadingNode("Topics", "h1"),
        createParagraph("Everything we write about, with how much we've written on each."),
      ]),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    await expect(canvas.queryByText("Browse all topics")).not.toBeInTheDocument()
  },
}

const heroText = createRichText([
  createHeadingNode("Topics", "h1"),
  createParagraph("Everything we write about, with how much we've written on each."),
])

const links = [
  { link: { type: "custom" as const, url: "/volumes", label: "Read the volumes" } },
  {
    link: {
      type: "custom" as const,
      url: "/about",
      label: "About us",
      variant: "outline" as const,
    },
  },
]

/** The hero's links, as buttons under its text. */
export const WithLinks: Story = {
  args: { hero: { type: "pageHero", richText: heroText, links } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Read the volumes" })).toHaveAttribute(
      "href",
      "/volumes",
    )
    await expect(canvas.getByRole("link", { name: "About us" })).toBeInTheDocument()
  },
}

/**
 * A hero with media, above the text at the shell's width, as an article's image sits above its
 * title. A High impact hero draws the same way here: its picture sits above the heading.
 */
export const WithImage: Story = {
  args: { hero: { type: "mediumImpact", richText: heroText, links, media: landscapeImage } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("img", { name: "Mountains at sunset" })).toBeInTheDocument()
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  },
}
