import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import React from "react"
import { expect, spyOn, within } from "storybook/test"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"
import { Newsreel } from "@/components/Newsreel"
import { RecommendedArticles } from "@/components/RecommendedArticles"
import { resetRecommendedCandidates } from "@/components/RecommendedArticles/candidates"
import { withBetaFeatures } from "@/stories/fixtures/betaFeatures"
import { articles } from "@/stories/fixtures/docs"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { ReadNext } from "."

const current = articles[0]!.slug

const candidates = articles.slice(0, 10).map((article, i): RecommendedArticleCandidate => ({
  slug: article.slug,
  title: article.title,
  metaImage: article.meta?.image as RecommendedArticleCandidate["metaImage"],
  metaDescription: article.meta?.description ?? null,
  publishedAt: article.publishedAt ?? null,
  engagementScore: 10 - i,
}))

/** Stand-ins for the aside's Panel blocks, which render on the server. */
const panels = (
  <>
    {["Most read", "Latest volume"].map((title) => (
      <section key={title} className="space-y-3 border-t pt-3">
        <h2 className="mt-0! text-2xl md:text-3xl">{title}</h2>
        <p className="text-muted-foreground font-serif text-sm">A panel the template chose.</p>
      </section>
    ))}
  </>
)

const meta = {
  title: "Components/ReadNext",
  component: ReadNext,
  decorators: [withBetaFeatures()],
  parameters: { layout: "fullscreen", ...isolatedDocs("1100px") },
  beforeEach: () => {
    resetRecommendedCandidates()
    const fetchSpy = spyOn(window, "fetch").mockImplementation(
      async () => new Response(JSON.stringify({ candidates })),
    )
    return () => fetchSpy.mockRestore()
  },
  args: {
    reel: <Newsreel currentArticleSlug={current} />,
    recommended: <RecommendedArticles currentArticleSlug={current} className="" withNewsreel />,
    panels,
  },
} satisfies Meta<typeof ReadNext>

export default meta
type Story = StoryObj<typeof meta>

export const Everything: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const reel = await canvas.findByRole("region", { name: "Articles to read next" })
    const recommended = canvas.getByRole("region", { name: "Recommended articles" })
    const links = await within(recommended).findAllByRole("link")
    await expect(links).toHaveLength(4)
    // Recommended never repeats what the reel shows.
    const inReel = within(reel)
      .getAllByRole("button", { name: /^Show \d of \d: / })
      .map((b) => b.getAttribute("aria-label")!.replace(/^Show \d of \d: /, ""))
    for (const link of links) {
      for (const title of inReel) await expect(link).not.toHaveTextContent(title)
    }
    // Three columns, in reading order: reel, Recommended, panels.
    const aside = canvas.getByRole("complementary", { name: "More to read" })
    const [r, m, a] = [reel, recommended, aside].map((el) => el.getBoundingClientRect())
    await expect(r!.right).toBeLessThanOrEqual(m!.left)
    await expect(m!.right).toBeLessThanOrEqual(a!.left)
    await expect(Math.abs(r!.top - a!.top)).toBeLessThan(80)
    // Neither side column opens with a rule: the section's own top border is enough.
    await expect(getComputedStyle(aside.firstElementChild!).borderTopWidth).toBe("0px")
    const reelSection = reel.closest("section")!
    await expect(getComputedStyle(reelSection).borderTopWidth).toBe("0px")
  },
}

export const Phone: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const reel = await canvas.findByRole("region", { name: "Articles to read next" })
    const recommended = canvas.getByRole("region", { name: "Recommended articles" })
    const aside = canvas.getByRole("complementary", { name: "More to read" })
    const [r, m, a] = [reel, recommended, aside].map((el) => el.getBoundingClientRect())
    // The reel fills the column, like the sections under it.
    await expect(Math.abs(r!.width - m!.width)).toBeLessThan(1)
    await expect(r!.bottom).toBeLessThanOrEqual(m!.top)
    await expect(m!.bottom).toBeLessThanOrEqual(a!.top)
  },
}

export const WithoutNewsreel: Story = {
  args: {
    reel: null,
    recommended: <RecommendedArticles currentArticleSlug={current} className="" />,
  },
}

export const WithoutPanels: Story = {
  args: { panels: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const reel = await canvas.findByRole("region", { name: "Articles to read next" })
    const recommended = canvas.getByRole("region", { name: "Recommended articles" })
    await expect(reel.getBoundingClientRect().right).toBeLessThanOrEqual(
      recommended.getBoundingClientRect().left,
    )
  },
}

/** Newsreel renders nothing when it has nothing to promote. */
function EmptyReel(): React.ReactNode {
  return null
}

export const EmptyNewsreel: Story = {
  args: { reel: <EmptyReel /> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const recommended = canvas.getByRole("region", { name: "Recommended articles" })
    await within(recommended).findAllByRole("link")
    // No blank strip where the reel would be.
    const section = recommended.parentElement!.parentElement!
    await expect(recommended.getBoundingClientRect().left).toBeCloseTo(
      section.getBoundingClientRect().left,
      0,
    )
  },
}

export const RecommendedOnly: Story = {
  args: {
    reel: null,
    recommended: <RecommendedArticles currentArticleSlug={current} className="" />,
    panels: null,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("complementary")).not.toBeInTheDocument()
  },
}
