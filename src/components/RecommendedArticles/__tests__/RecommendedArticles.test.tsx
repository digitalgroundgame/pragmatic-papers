import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

const view = vi.hoisted(() => ({ inView: true }))
vi.mock("@/hooks/useInView", () => ({
  useInView: () => ({ ref: { current: null }, inView: view.inView }),
}))

const load = vi.hoisted(() => vi.fn<() => Promise<RecommendedArticleCandidate[]>>())
vi.mock("../candidates", () => ({ loadRecommendedCandidates: load }))

const ga = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: ga }))

vi.mock("@/components/Media", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test stub, not real markup
  Media: ({ media }: { media: { alt: string } }) => <img alt={media.alt} />,
}))
vi.mock("@/components/TimeAgo", () => ({ TimeAgo: () => null }))

import { RecommendedArticles } from ".."

const candidate = (slug: string, score: number, picture = false): RecommendedArticleCandidate => ({
  slug,
  title: `Title ${slug}`,
  metaImage: picture
    ? ({ id: 1, alt: `Picture ${slug}` } as RecommendedArticleCandidate["metaImage"])
    : null,
  metaDescription: picture ? `About ${slug}` : null,
  publishedAt: null,
  engagementScore: score,
})

beforeEach(() => {
  view.inView = true
  load.mockReset()
  ga.mockClear()
})
afterEach(cleanup)

const shownSlugs = () =>
  screen.getAllByRole("link").map((l) => l.getAttribute("href")!.replace("/articles/", ""))

describe("RecommendedArticles", () => {
  it("shows placeholders until it's near the screen", () => {
    view.inView = false
    const { container } = render(<RecommendedArticles currentArticleSlug="current" />)
    expect(load).not.toHaveBeenCalled()
    expect(container.querySelectorAll("[data-slot=skeleton]").length).toBeGreaterThan(0)
  })

  it("samples up to four articles other than the one being read", async () => {
    load.mockResolvedValue(
      ["current", "a", "b", "c", "d", "e"].map((s, i) => candidate(s, i + 1, i === 1)),
    )
    render(<RecommendedArticles currentArticleSlug="current" />)
    await screen.findAllByRole("link")
    const slugs = shownSlugs()
    expect(slugs).toHaveLength(4)
    expect(slugs).not.toContain("current")
    expect(ga).toHaveBeenCalledWith("event", "recommended_section_view", {
      source_slug: "current",
      count: 4,
    })
  })

  it("leaves out what Newsreel promotes when it shows above", async () => {
    // Newsreel takes the five most engaging; the two left are all Recommended can show.
    load.mockResolvedValue(["a", "b", "c", "d", "e", "f", "g"].map((s, i) => candidate(s, 10 - i)))
    render(<RecommendedArticles currentArticleSlug="current" withNewsreel />)
    await screen.findAllByRole("link")
    expect(shownSlugs().sort()).toEqual(["f", "g"])
  })

  it("shows a picture and summary when the article has them, and reports clicks", async () => {
    load.mockResolvedValue([candidate("a", 1, true)])
    render(<RecommendedArticles currentArticleSlug="current" />)
    const link = await screen.findByRole("link")
    expect(screen.getByRole("img", { name: "Picture a" })).toBeInTheDocument()
    expect(screen.getByText("About a")).toBeInTheDocument()
    link.addEventListener("click", (e) => e.preventDefault())
    fireEvent.click(link)
    expect(ga).toHaveBeenCalledWith("event", "recommended_article_click", {
      source_slug: "current",
      target_slug: "a",
      position: 1,
    })
  })

  it("renders nothing when there's nothing to recommend or the fetch fails", async () => {
    load.mockResolvedValue([candidate("current", 1)])
    const { container, unmount } = render(<RecommendedArticles currentArticleSlug="current" />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(ga).not.toHaveBeenCalled()
    unmount()
    load.mockRejectedValue(new Error("offline"))
    const failed = render(<RecommendedArticles currentArticleSlug="current" />)
    await waitFor(() => expect(failed.container).toBeEmptyDOMElement())
  })
})
