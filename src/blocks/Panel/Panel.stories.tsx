import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import type { Payload } from "payload"
import { expect, mocked, within } from "storybook/test"

import { getPayloadClient } from "@/data/payload"
import type { User } from "@/payload-types"
import { landscapeImage, squareImage } from "@/stories/fixtures/media"
import { createFakePayload } from "@/stories/fixtures/payload"

import { WithPanels } from "./Component"
import { PANEL_SOURCES } from "./config"

/** A Drizzle `sql` query's text, with its nested fragments, so a fake can tell the reads apart. */
const textOf = (query: unknown): string =>
  ((query as { queryChunks?: unknown[] }).queryChunks ?? [])
    .map((chunk) => {
      if (typeof chunk !== "object" || chunk === null) return ""
      if ("queryChunks" in chunk) return textOf(chunk)
      const value = (chunk as { value?: unknown }).value
      return Array.isArray(value) ? value.join("") : ""
    })
    .join("")

const topics = [
  { slug: "courts", name: "Courts", count: 12 },
  { slug: "elections", name: "Elections", count: 9 },
  { slug: "housing", name: "Housing", count: 4 },
]

/** What each panel's query answers, picked by a table or phrase only that query has. */
const ROWS: [match: string, rows: Record<string, unknown>[]][] = [
  [
    "article_views",
    [
      {
        slug: "the-docket",
        title: "What's on the docket this term",
        media: landscapeImage.id,
        views: 812,
      },
      { slug: "redistricting", title: "Redistricting, explained", media: null, views: 540 },
      { slug: "zoning", title: "The quiet fight over zoning", media: squareImage.id, views: 311 },
    ],
  ],
  [
    "FROM volumes v",
    [{ slug: "volume-12", title: "The long count", volume_number: 12, articles: 7 }],
  ],
  ["other.topics_id", topics.slice(1)],
  ["FROM topics t", topics],
  [
    "au.users_id",
    [
      { id: 1, count: 5 },
      { id: 2, count: 1 },
    ],
  ],
]

const users = [
  { id: 1, name: "Ada Reyes", slug: "ada-reyes", profileImage: squareImage },
  { id: 2, name: "Sam Okafor", slug: "sam-okafor", profileImage: null },
] as unknown as User[]

const fakePayload = (answer: (text: string) => Record<string, unknown>[]): Payload =>
  Object.assign(
    createFakePayload({ collections: { media: [landscapeImage, squareImage], users } }),
    {
      db: {
        drizzle: { execute: async (query: unknown) => ({ rows: answer(textOf(query)) }) },
      },
    },
  )

const panels = PANEL_SOURCES.map(({ value }, i) => ({
  id: String(i),
  blockType: "panel" as const,
  source: value,
  title: null,
}))

const meta = {
  title: "Blocks/Panel",
  component: WithPanels,
  parameters: { layout: "padded" },
  args: {
    panels,
    children: <p className="text-muted-foreground">The main column of the page.</p>,
  },
  beforeEach: () => {
    mocked(getPayloadClient).mockResolvedValue(
      fakePayload((text) => ROWS.find(([match]) => text.includes(match))?.[1] ?? []),
    )
  },
} satisfies Meta<typeof WithPanels>

export default meta
type Story = StoryObj<typeof meta>

/** Every panel on a topic's page, in the order the editors gave. */
export const OnATopic: Story = {
  args: { context: { topicId: 1 } },
  play: async ({ canvasElement }) => {
    const aside = within(await within(canvasElement).findByRole("complementary"))
    for (const heading of [
      "Most read in this topic",
      "Latest volume",
      "Browse topics",
      "Often paired with",
      "Who writes on this",
      "Search tips",
    ]) {
      await expect(aside.getByRole("heading", { name: heading })).toBeInTheDocument()
    }
  },
}

/** Off a topic's page, the panels about one topic leave themselves out. */
export const OffATopic: Story = {
  play: async ({ canvasElement }) => {
    const aside = within(await within(canvasElement).findByRole("complementary"))
    await expect(aside.getByRole("heading", { name: "Most read this week" })).toBeInTheDocument()
    await expect(
      aside.queryByRole("heading", { name: "Often paired with" }),
    ).not.toBeInTheDocument()
  },
}

/** Headings an editor wrote replace the panels' own. */
export const EditorHeadings: Story = {
  args: {
    panels: [
      { id: "a", source: "mostRead", title: "Readers' picks" },
      { id: "b", source: "topics", title: "Sections" },
    ],
  },
  play: async ({ canvasElement }) => {
    const aside = within(await within(canvasElement).findByRole("complementary"))
    await expect(aside.getByRole("heading", { name: "Readers' picks" })).toBeInTheDocument()
    await expect(aside.getByRole("heading", { name: "Sections" })).toBeInTheDocument()
  },
}

/** With no panels the aside is left out and the main column takes the width. */
export const NoPanels: Story = {
  args: { panels: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("The main column of the page.")).toBeInTheDocument()
    await expect(canvas.queryByRole("complementary")).not.toBeInTheDocument()
  },
}

/** A site with nothing published yet: every panel that reads content leaves itself out. */
export const NothingPublished: Story = {
  args: { context: { topicId: 1 } },
  beforeEach: () => {
    mocked(getPayloadClient).mockResolvedValue(fakePayload(() => []))
  },
  play: async ({ canvasElement }) => {
    const aside = within(await within(canvasElement).findByRole("complementary"))
    await expect(aside.getByRole("heading", { name: "Search tips" })).toBeInTheDocument()
    await expect(aside.queryByRole("heading", { name: /Most read/ })).not.toBeInTheDocument()
  },
}
