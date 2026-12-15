import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"
import { resetRecommendedCandidates } from "@/components/RecommendedArticles/candidates"
import { withBetaFeatures } from "@/stories/fixtures/betaFeatures"
import { articles } from "@/stories/fixtures/docs"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { Newsreel } from "."

const candidates = articles.slice(0, 7).map((article, i): RecommendedArticleCandidate => ({
  slug: article.slug,
  title: article.title,
  metaImage: article.meta?.image as RecommendedArticleCandidate["metaImage"],
  metaDescription: article.meta?.description ?? null,
  publishedAt: article.publishedAt ?? null,
  engagementScore: 7 - i,
}))

function respondWith(response: () => Promise<Response>) {
  return () => {
    resetRecommendedCandidates()
    const fetchSpy = spyOn(window, "fetch").mockImplementation(response)
    return () => fetchSpy.mockRestore()
  }
}

const loaded = respondWith(async () => new Response(JSON.stringify({ candidates })))

const meta = {
  title: "Components/Newsreel",
  component: Newsreel,
  decorators: [withBetaFeatures()],
  parameters: { layout: "padded", ...isolatedDocs("760px") },
  args: { currentArticleSlug: articles[0]!.slug },
} satisfies Meta<typeof Newsreel>

export default meta
type Story = StoryObj<typeof meta>

const activeSlideLink = async (canvasElement: HTMLElement) => {
  const reel = await within(canvasElement).findByRole("region", { name: "Articles to read next" })
  // Only the slide on show is in the accessibility tree; the rest are hidden and inert.
  return within(reel).getByRole("link")
}

export const Loaded: Story = {
  beforeEach: loaded,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement)
    const segments = await canvas.findAllByRole("button", { name: /^Show \d of 5/ })
    await expect(segments).toHaveLength(5)
    await expect(segments[0]).toHaveAttribute("aria-current", "true")
    for (const segment of segments) {
      await expect(segment.firstElementChild!.getBoundingClientRect().width).toBeGreaterThan(10)
    }
    // Vertical by default, like a phone's stories.
    const reel = canvas.getByRole("region", { name: "Articles to read next" })
    const { width, height } = reel.getBoundingClientRect()
    await expect(height).toBeGreaterThan(width)
    // The article being read is never promoted.
    const link = await activeSlideLink(canvasElement)
    await expect(link).not.toHaveAttribute("href", `/articles/${args.currentArticleSlug}`)
    await expect(link).toHaveAttribute("href", `/articles/${candidates[1]!.slug}`)
  },
}

export const Horizontal: Story = {
  args: { orientation: "horizontal" },
  beforeEach: loaded,
  play: async ({ canvasElement }) => {
    const reel = await within(canvasElement).findByRole("region", {
      name: "Articles to read next",
    })
    const { width, height } = reel.getBoundingClientRect()
    await expect(width).toBeGreaterThan(height)
  },
}

export const Controls: Story = {
  beforeEach: loaded,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Next article" }))
    await expect(await activeSlideLink(canvasElement)).toHaveAttribute(
      "href",
      `/articles/${candidates[2]!.slug}`,
    )
    await userEvent.click(canvas.getByRole("button", { name: "Previous article" }))
    await userEvent.click(canvas.getByRole("button", { name: "Previous article" }))
    // Back past the first wraps round to the last.
    await expect(await activeSlideLink(canvasElement)).toHaveAttribute(
      "href",
      `/articles/${candidates[5]!.slug}`,
    )
    await userEvent.click(canvas.getByRole("button", { name: /^Show 3 of 5/ }))
    await expect(canvas.getByRole("button", { name: /^Show 3 of 5/ })).toHaveAttribute(
      "aria-current",
      "true",
    )
  },
}

export const Pause: Story = {
  beforeEach: loaded,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // Hidden for readers who ask for reduced motion, where nothing plays.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    await userEvent.click(await canvas.findByRole("button", { name: "Pause" }))
    await expect(canvas.getByRole("button", { name: "Play" })).toBeInTheDocument()
  },
}

export const Keyboard: Story = {
  beforeEach: loaded,
  play: async ({ canvasElement }) => {
    const first = await activeSlideLink(canvasElement)
    first.focus()
    await userEvent.keyboard("{ArrowRight}")
    // Focus moves to the next slide's link instead of dropping to the page.
    await waitFor(() => expect(document.activeElement).not.toBe(first))
    await expect(document.activeElement).toBe(await activeSlideLink(canvasElement))
  },
}

export const Loading: Story = {
  beforeEach: respondWith(() => new Promise<Response>(() => undefined)),
}

export const Unavailable: Story = {
  // Renders nothing, so the docs page leaves it out.
  tags: ["!autodocs"],
  beforeEach: respondWith(async () => new Response("", { status: 500 })),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement).toBeEmptyDOMElement())
  },
}
