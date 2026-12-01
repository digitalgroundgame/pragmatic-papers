import { cleanup, render, screen, within } from "@testing-library/react"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Media, User } from "@/payload-types"

const { execute, find } = vi.hoisted(() => ({ execute: vi.fn(), find: vi.fn() }))

interface Query {
  text: string
  values: unknown[]
}

// Each query keeps its text and values, with nested fragments spelled out, so a test can
// answer it by what it asks and check what it was given.
vi.mock("@payloadcms/db-postgres/drizzle", () => ({
  sql: (strings: TemplateStringsArray, ...values: unknown[]): Query => ({
    text: strings.reduce((out, s, i) => {
      const v = values[i - 1] as Query | undefined
      return out + (v && typeof v === "object" && "text" in v ? v.text : "$") + s
    }),
    values,
  }),
}))
vi.mock("@/data/payload", () => ({
  getPayloadClient: async () => ({ db: { drizzle: { execute } }, find }),
}))

import {
  AsidePanel,
  ContributorsPanel,
  LatestVolumePanel,
  MostReadPanel,
  RelatedTopicsPanel,
  SearchTipsPanel,
  TopicsPanel,
  WithAside,
} from "../index"

const media = (id: number): Media =>
  ({
    id,
    url: `/media/${id}.jpg`,
    alt: `Picture ${id}`,
    mimeType: "image/jpeg",
    width: 800,
    height: 600,
  }) as Media

/** Answers each query whose text holds `match` with `rows`. */
function answer(...pairs: [match: string, rows: unknown[]][]): void {
  execute.mockImplementation(async (q: Query) => {
    const hit = pairs.find(([match]) => q.text.includes(match))
    return { rows: hit ? hit[1] : [] }
  })
}

const renderNode = async (node: Promise<React.ReactNode> | React.ReactNode) =>
  render(<>{await node}</>)

beforeEach(() => {
  execute.mockReset()
  find.mockReset()
  find.mockResolvedValue({ docs: [] })
})
afterEach(cleanup)

describe("WithAside", () => {
  it("puts the aside after the main column, labelled", () => {
    render(
      <WithAside aside={<p>side</p>}>
        <p>main</p>
      </WithAside>,
    )
    const aside = screen.getByRole("complementary", { name: "More to read" })
    expect(aside).toHaveTextContent("side")
    expect(screen.getByText("main").compareDocumentPosition(aside)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})

describe("WithAside without panels", () => {
  it("gives the main column the page's width", () => {
    render(
      <WithAside aside={null}>
        <p>main</p>
      </WithAside>,
    )
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(screen.getByText("main").parentElement).not.toHaveClass("grid")
  })
})

describe("panel titles", () => {
  it("use the editor's heading over each panel's own", async () => {
    answer(
      ["article_views", [{ slug: "a", title: "A", media: null, views: 1 }]],
      ["FROM volumes", [{ slug: "v", title: "V", volume_number: 1, articles: 1 }]],
      ["LIMIT 8", [{ slug: "t", name: "T", count: 1 }]],
      ["other.topics_id <>", [{ slug: "r", name: "R", count: 1 }]],
      ["au.users_id", [{ id: 1, count: 1 }]],
    )
    find.mockResolvedValue({ docs: [{ id: 1, name: "Ada", slug: "ada", profileImage: null }] })
    await renderNode(
      Promise.all([
        MostReadPanel({ title: "Popular" }),
        LatestVolumePanel({ title: "New issue" }),
        TopicsPanel({ title: "Sections" }),
        RelatedTopicsPanel({ topicId: 1, title: "See also" }),
        ContributorsPanel({ topicId: 1, title: "Writers" }),
        SearchTipsPanel({ title: "How to search" }),
      ]),
    )
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Popular",
      "New issue",
      "Sections",
      "See also",
      "Writers",
      "How to search",
    ])
  })
})

describe("AsidePanel", () => {
  it("heads its section with the title", () => {
    render(
      <AsidePanel title="Panel" className="extra">
        <p>body</p>
      </AsidePanel>,
    )
    const heading = screen.getByRole("heading", { level: 2, name: "Panel" })
    expect(heading.parentElement).toHaveClass("extra")
    expect(heading.parentElement).toHaveTextContent("body")
  })
})

describe("MostReadPanel", () => {
  it("renders nothing when nothing was read this week", async () => {
    answer()
    const { container } = await renderNode(MostReadPanel({}))
    expect(container).toBeEmptyDOMElement()
    expect(find).not.toHaveBeenCalled()
  })

  it("ranks the week's articles with their pictures", async () => {
    answer([
      "article_views",
      [
        { slug: "first", title: "First", media: 7, views: 30 },
        { slug: "second", title: "Second", media: null, views: 10 },
        { slug: "third", title: "Third", media: 99, views: 5 },
      ],
    ])
    find.mockResolvedValue({ docs: [media(7)] })
    await renderNode(MostReadPanel({}))

    expect(screen.getByRole("heading", { name: "Most read this week" })).toBeInTheDocument()
    const items = within(screen.getByRole("list")).getAllByRole("listitem")
    expect(items).toHaveLength(3)
    expect(items.map((li) => li.querySelector("[data-rank]")?.textContent)).toEqual(["1", "2", "3"])
    expect(within(items[0]!).getByRole("link", { name: /First/ })).toHaveAttribute(
      "href",
      "/articles/first",
    )
    expect(within(items[0]!).getByRole("img")).toHaveAttribute("alt", "Picture 7")
    // Media 99 isn't found, so the third tile has no picture either.
    expect(within(items[2]!).queryByRole("img")).not.toBeInTheDocument()
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "media", where: { id: { in: [7, 99] } } }),
    )
  })

  it("skips the media lookup when no article has a picture", async () => {
    answer(["article_views", [{ slug: "a", title: "A", media: null, views: 1 }]])
    await renderNode(MostReadPanel({}))
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
    expect(find).not.toHaveBeenCalled()
  })

  it("narrows to a topic when given one", async () => {
    answer(["article_views", [{ slug: "a", title: "A", media: null, views: 1 }]])
    await renderNode(MostReadPanel({ topicId: 12 }))
    expect(screen.getByRole("heading", { name: "Most read in this topic" })).toBeInTheDocument()
    const query = execute.mock.calls.at(-1)![0] as Query
    expect(query.text).toContain("r.topics_id =")
    expect(JSON.stringify(query.values)).toContain("12")
  })
})

describe("LatestVolumePanel", () => {
  it("renders nothing without a published volume", async () => {
    answer()
    const { container } = await renderNode(LatestVolumePanel())
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [1, "1 article"],
    [4, "4 articles"],
  ])("links the newest volume with its count (%i)", async (articles, label) => {
    answer(["FROM volumes", [{ slug: "v-3", title: "Third", volume_number: 3, articles }]])
    await renderNode(LatestVolumePanel())
    const link = screen.getByRole("link", { name: /Third/ })
    expect(link).toHaveAttribute("href", "/volumes/v-3")
    expect(link).toHaveTextContent("Volume 3")
    expect(link).toHaveTextContent(label)
  })
})

describe("TopicsPanel", () => {
  it("renders nothing without topics", async () => {
    answer()
    const { container } = await renderNode(TopicsPanel())
    expect(container).toBeEmptyDOMElement()
  })

  it("lists topics with counts and links to all of them", async () => {
    answer([
      "LIMIT 8",
      [
        { slug: "courts", name: "Courts", count: 9 },
        { slug: "senate", name: "Senate", count: 3 },
      ],
    ])
    await renderNode(TopicsPanel())
    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(2)
    expect(within(items[0]!).getByRole("link", { name: "Courts" })).toHaveAttribute(
      "href",
      "/topics/courts",
    )
    expect(items[0]).toHaveTextContent("9")
    expect(screen.getByRole("link", { name: "All topics" })).toHaveAttribute("href", "/topics")
  })
})

describe("RelatedTopicsPanel", () => {
  it("renders nothing when no other topic shares an article", async () => {
    answer()
    const { container } = await renderNode(RelatedTopicsPanel({ topicId: 1 }))
    expect(container).toBeEmptyDOMElement()
  })

  it("lists the topics that share this one's articles, leaving this one out", async () => {
    answer(["other.topics_id <>", [{ slug: "judges", name: "Judges", count: 2 }]])
    await renderNode(RelatedTopicsPanel({ topicId: 5 }))
    expect(screen.getByRole("heading", { name: "Often paired with" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Judges" })).toHaveAttribute("href", "/topics/judges")
    expect((execute.mock.calls[0]![0] as Query).values).toContain(5)
  })
})

describe("ContributorsPanel", () => {
  const user = (id: number, name: string): User =>
    ({ id, name, slug: name.toLowerCase(), profileImage: null }) as unknown as User

  it("renders nothing, and asks Payload nothing, when nobody has written on the topic", async () => {
    answer()
    const { container } = await renderNode(ContributorsPanel({ topicId: 1 }))
    expect(container).toBeEmptyDOMElement()
    expect(find).not.toHaveBeenCalled()
  })

  it("lists writers by count in the query's order, skipping users not found", async () => {
    answer([
      "au.users_id",
      [
        { id: 2, count: 5 },
        { id: 3, count: 2 },
        { id: 1, count: 1 },
      ],
    ])
    // Payload returns them in its own order, and user 3 is gone.
    find.mockResolvedValue({ docs: [user(1, "Ada"), user(2, "Bo")] })
    await renderNode(ContributorsPanel({ topicId: 4 }))

    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent("Bo")
    expect(items[0]).toHaveTextContent("5 articles")
    expect(items[1]).toHaveTextContent("Ada")
    expect(items[1]).toHaveTextContent("1 article")
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", where: { id: { in: [2, 3, 1] } } }),
    )
  })
})

describe("SearchTipsPanel", () => {
  it("shows the query syntax", () => {
    render(<SearchTipsPanel />)
    expect(screen.getByRole("heading", { name: "Search tips" })).toBeInTheDocument()
    expect(screen.getByText('"exact phrase"')).toBeInTheDocument()
    expect(screen.getByText("senate -house")).toBeInTheDocument()
    expect(screen.getByText("courts or judges")).toBeInTheDocument()
  })
})
