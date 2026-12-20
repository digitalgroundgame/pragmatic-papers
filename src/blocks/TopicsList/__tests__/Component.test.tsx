import { cleanup, render, screen } from "@testing-library/react"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { find, articleCountsByTopic, topicCovers, notFound } = vi.hoisted(() => ({
  find: vi.fn(),
  articleCountsByTopic: vi.fn(),
  topicCovers: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND")
  }),
}))

vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock("next/navigation", () => ({ notFound }))
vi.mock("@/data/payload", () => ({ getPayloadClient: async () => ({ find }) }))
vi.mock("@/data/topics", () => ({ articleCountsByTopic, topicCovers }))

import { TOPICS_PER_PAGE, TopicsListBlock } from "../Component"

const cover = (id: number) => ({
  id,
  url: `/media/${id}.jpg`,
  alt: `Cover ${id}`,
  mimeType: "image/jpeg",
  width: 800,
  height: 600,
})

const topics = (docs: unknown[], page = 1, totalPages = 1) =>
  find.mockResolvedValue({ docs, page, totalPages })

const renderBlock = async (props: Parameters<typeof TopicsListBlock>[0]) =>
  render((await TopicsListBlock(props)) as React.ReactElement)

beforeEach(() => {
  find.mockReset()
  notFound.mockClear()
  articleCountsByTopic.mockResolvedValue(new Map())
  topicCovers.mockResolvedValue(new Map())
})
afterEach(cleanup)

describe("TopicsListBlock", () => {
  it("lists topics with their counts, covers and links", async () => {
    topics([
      { id: 1, name: "Courts", slug: "courts", description: "Judges", meta: {} },
      { id: 2, name: "Senate", slug: "senate", meta: { image: cover(9) } },
      { id: 3, name: "New", slug: "new" },
    ])
    articleCountsByTopic.mockResolvedValue(
      new Map([
        [1, 4],
        [2, 1],
      ]),
    )
    topicCovers.mockResolvedValue(
      new Map([
        [1, cover(7)],
        [2, cover(8)],
      ]),
    )
    await renderBlock({})

    expect(screen.getByRole("region", { name: "All topics" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Courts" })).toHaveAttribute("href", "/topics/courts")
    expect(screen.getByText("4 articles")).toBeInTheDocument()
    expect(screen.getByText("1 article")).toBeInTheDocument()
    expect(screen.getByText("0 articles")).toBeInTheDocument()
    // A topic's own picture wins over its newest article's.
    expect(screen.getAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual([
      "Cover 7",
      "Cover 9",
    ])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "topics", limit: TOPICS_PER_PAGE, page: 1 }),
    )
  })

  it("shows the editor's message, or the usual one, when there are no topics", async () => {
    topics([])
    await renderBlock({ emptyMessage: "Nothing yet" })
    expect(screen.getByText("Nothing yet")).toBeInTheDocument()
    cleanup()
    await renderBlock({ emptyMessage: null })
    expect(screen.getByText("No topics found.")).toBeInTheDocument()
  })

  it("is not found past the last page, but page one always renders", async () => {
    topics([], 3, 2)
    await expect(TopicsListBlock({ pageNumber: 3 })).rejects.toThrow("NEXT_NOT_FOUND")
    topics([], 1, 0)
    await renderBlock({ pageNumber: 1 })
    expect(notFound).toHaveBeenCalledTimes(1)
  })

  it("links its later pages under the page's path, and the first page at it", async () => {
    topics([{ id: 1, name: "Economy", slug: "economy" }], 2, 3)
    await renderBlock({ pageNumber: 2, basePath: "/topics" })
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute("href", "/topics")
    expect(screen.getByRole("link", { name: "3" })).toHaveAttribute("href", "/topics/page/3")
  })

  it("shows no page links where the page has no route for later pages", async () => {
    topics([{ id: 1, name: "Economy", slug: "economy" }], 1, 3)
    await renderBlock({})
    expect(screen.queryByRole("navigation", { name: "pagination" })).not.toBeInTheDocument()
  })
})
