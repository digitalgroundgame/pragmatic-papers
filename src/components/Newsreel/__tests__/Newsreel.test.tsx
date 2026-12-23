import { cleanup, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

const view = vi.hoisted(() => ({ inView: true }))
vi.mock("@/hooks/useInView", () => ({
  useInView: () => ({ ref: { current: null }, inView: view.inView }),
}))

const load = vi.hoisted(() => vi.fn<() => Promise<RecommendedArticleCandidate[]>>())
vi.mock("@/components/RecommendedArticles/candidates", () => ({
  loadRecommendedCandidates: load,
}))

const ga = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: ga }))

vi.mock("@/components/BetaBadge", () => ({ BetaBadge: () => null }))

vi.mock("../Reel.lazy", () => ({
  Reel: ({ slides }: { slides: RecommendedArticleCandidate[] }) => (
    <ol aria-label="Reel">
      {slides.map((s) => (
        <li key={s.slug}>{s.slug}</li>
      ))}
    </ol>
  ),
}))

import { Newsreel } from ".."

const candidate = (slug: string, score: number): RecommendedArticleCandidate => ({
  slug,
  title: slug,
  metaImage: null,
  metaDescription: null,
  publishedAt: null,
  engagementScore: score,
})

beforeEach(() => {
  view.inView = true
  load.mockReset()
  ga.mockClear()
})
afterEach(cleanup)

describe("Newsreel", () => {
  it("waits until it's near the screen before fetching, showing a placeholder", () => {
    view.inView = false
    const { container } = render(<Newsreel currentArticleSlug="current" />)
    expect(load).not.toHaveBeenCalled()
    expect(screen.getByRole("heading", { name: "Newsreel" })).toBeInTheDocument()
    expect(container.querySelector("[data-slot=skeleton]")).toBeInTheDocument()
  })

  it("promotes the top articles other than the one being read, and reports it", async () => {
    load.mockResolvedValue([candidate("current", 9), candidate("a", 3), candidate("b", 5)])
    render(<Newsreel currentArticleSlug="current" />)
    const items = await screen.findAllByRole("listitem")
    expect(items.map((i) => i.textContent)).toEqual(["b", "a"])
    expect(ga).toHaveBeenCalledWith("event", "newsreel_view", { source_slug: "current", count: 2 })
  })

  it("is vertical by default and horizontal when asked", async () => {
    load.mockResolvedValue([candidate("a", 1)])
    const { container, rerender } = render(<Newsreel currentArticleSlug="current" />)
    await screen.findByRole("list", { name: "Reel" })
    expect(container.querySelector(".aspect-\\[9\\/16\\]")).toBeInTheDocument()
    rerender(<Newsreel currentArticleSlug="current" orientation="horizontal" />)
    expect(container.querySelector(".aspect-\\[4\\/5\\]")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Newsreel" })).toHaveClass("mb-4")
  })

  it("renders nothing when there's nothing to promote", async () => {
    load.mockResolvedValue([candidate("current", 9)])
    const { container } = render(<Newsreel currentArticleSlug="current" />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(ga).not.toHaveBeenCalled()
  })

  it("renders nothing when the candidates fail to load", async () => {
    load.mockRejectedValue(new Error("offline"))
    const { container } = render(<Newsreel currentArticleSlug="current" />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
