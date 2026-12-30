import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { find, execute } = vi.hoisted(() => ({ find: vi.fn(), execute: vi.fn() }))

interface Query {
  text: string
  values: unknown[]
}

vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock("@payload-config", () => ({ default: {} }))
vi.mock("@/data/payload", () => ({
  getPayloadClient: async () => ({ find, db: { drizzle: { execute } } }),
}))
vi.mock("@payloadcms/db-postgres", () => ({
  sql: (strings: TemplateStringsArray, ...values: unknown[]): Query => ({
    text: strings.join("$"),
    values,
  }),
}))
// The aside's panels query Postgres and have their own tests; this one is about the results.
vi.mock("@/components/Aside", () => ({
  WithAside: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SearchTipsPanel: () => null,
  TopicsPanel: () => null,
  MostReadPanel: () => null,
}))

import SearchPage from "../page"

interface Params {
  q?: string | string[]
  p?: string | string[]
}
const renderPage = async (params: Params) =>
  render((await SearchPage({ searchParams: Promise.resolve(params) })) as React.ReactElement)

const row = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Result ${id}`,
  slug: `result-${id}`,
  excerpt: `Excerpt ${id}`,
  doc: { relationTo: "articles", value: 100 + id },
  ...extra,
})

/** Payload's answers, by collection. */
function payloadHas(collections: Record<string, unknown[]>): void {
  find.mockImplementation(async ({ collection }: { collection: string }) => {
    const docs = collections[collection] ?? []
    return { docs, totalDocs: docs.length, totalPages: 1, page: 1 }
  })
}

/** The ranked ids and the total count the full-text queries answer. */
function ranks(ids: number[], total = ids.length): void {
  execute.mockImplementation(async (q: Query) =>
    q.text.includes("COUNT(*)")
      ? { rows: [{ count: total }] }
      : { rows: ids.map((id, i) => ({ id, rank: 1 - i / 10 })) },
  )
}

beforeEach(() => {
  find.mockReset()
  execute.mockReset()
  payloadHas({})
})
afterEach(cleanup)

describe("SearchPage", () => {
  it("draws its form with the site's Input and Button", async () => {
    await renderPage({})

    const field = screen.getByRole("searchbox", { name: "Search the site" })
    expect(field).toHaveAttribute("data-slot", "input")
    expect(field).toHaveAttribute("name", "q")
    const submit = screen.getByRole("button", { name: "Search" })
    expect(submit).toHaveAttribute("data-slot", "button")
    expect(submit).toHaveAttribute("type", "submit")
  })

  it("shows the search its URL names, whatever was typed before", async () => {
    ranks([])
    const search = async (q: string) =>
      (await SearchPage({ searchParams: Promise.resolve({ q }) })) as React.ReactElement
    const { rerender } = render(await search("senate"))
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "house" } })
    rerender(await search("house"))
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "courts" } })

    rerender(await search("senate"))
    expect(screen.getByRole("searchbox")).toHaveValue("senate")
  })

  it("lists the top results by priority with no query, and no result count", async () => {
    payloadHas({ search: [row(1), row(2)] })
    await renderPage({})

    expect(execute).not.toHaveBeenCalled()
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "search", sort: "-priority", page: 1 }),
    )
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Result 1",
      "Result 2",
    ])
    expect(screen.queryByText(/Showing|no results/)).not.toBeInTheDocument()
  })

  it("keeps Postgres's ranking, which Payload's find doesn't", async () => {
    ranks([3, 1, 2], 23)
    // Payload hands them back in id order, and one has gone since the ranking.
    payloadHas({ search: [row(1), row(3)] })
    await renderPage({ q: "courts" })

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Result 3",
      "Result 1",
    ])
    expect(screen.getByRole("searchbox")).toHaveValue("courts")
    expect(screen.getByText("Showing 1 - 10 of 23 Results")).toBeInTheDocument()
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "search", where: { id: { in: [3, 1, 2] } } }),
    )
  })

  it("pages through results, with the query in every page's link", async () => {
    ranks([11], 23)
    payloadHas({ search: [row(11)] })
    await renderPage({ q: ["a & b", "ignored"], p: "2" })

    const [ranked] = execute.mock.calls.map(([q]) => q as Query)
    expect(ranked!.values).toEqual(["a & b", "a & b", 10, 10])
    expect(screen.getByText("Showing 11 - 20 of 23 Results")).toBeInTheDocument()
    const next = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href") === "/search?q=a%20%26%20b&p=3")
    expect(next).toBeDefined()
  })

  it.each([["0"], ["-2"], ["1.5"], ["abc"], ["99999999999999999999"]])(
    "treats p=%s as the first page",
    async (p) => {
      ranks([], 0)
      await renderPage({ q: "x", p })
      const [ranked] = execute.mock.calls.map(([q]) => q as Query)
      expect(ranked!.values.at(-1)).toBe(0)
    },
  )

  it("asks Payload for the first page when p is too large, with no query", async () => {
    await renderPage({ p: "99999999999999999999" })
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: "search", page: 1 }))
  })

  it("keeps the largest page's offset in digits Postgres reads as a bigint", async () => {
    ranks([], 0)
    await renderPage({ q: "x", p: String(Number.MAX_SAFE_INTEGER) })
    const [ranked] = execute.mock.calls.map(([q]) => q as Query)
    expect(String(ranked!.values.at(-1))).toMatch(/^\d+$/)
  })

  it("trims the query and cuts it at 200 characters", async () => {
    ranks([], 0)
    await renderPage({ q: `  ${"a".repeat(250)}` })
    const [ranked] = execute.mock.calls.map(([q]) => q as Query)
    expect(ranked!.values[0]).toBe("a".repeat(198))
  })

  it("says so when nothing matches, without asking Payload for rows", async () => {
    ranks([], 0)
    await renderPage({ q: "nothing" })
    expect(screen.getAllByText("Search produced no results.")[0]).toBeInTheDocument()
    expect(find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: "search" }))
  })

  it("gives articles their bylines and topic badges, and names other kinds", async () => {
    ranks([1, 2])
    payloadHas({
      search: [
        row(1, { topics: "Courts, Gone" }),
        row(2, { doc: { relationTo: "volumes", value: 5 }, slug: "v-5" }),
      ],
      topics: [
        { name: "Courts", slug: "courts" },
        { name: "No slug", slug: null },
      ],
      articles: [
        { id: 101, authors: [{ id: 9, name: "Ada Lovelace", slug: "ada", profileImage: null }] },
      ],
    })
    await renderPage({ q: "x" })

    const tile = (title: string) =>
      screen.getByRole("heading", { name: title }).closest<HTMLElement>(".group\\/card")!
    const article = tile("Result 1")
    const volume = tile("Result 2")
    expect(within(article).getByRole("link", { name: "Result 1" })).toHaveAttribute(
      "href",
      "/articles/result-1",
    )
    expect(article).toHaveTextContent("Ada Lovelace")
    // "Gone" names a topic that no longer exists, so it gets no badge.
    expect(within(article).getByRole("link", { name: "Courts" })).toHaveAttribute(
      "href",
      "/topics/courts",
    )
    expect(within(article).queryByText("Gone")).not.toBeInTheDocument()
    expect(within(article).queryByText("Volume")).not.toBeInTheDocument()

    expect(within(volume).getByRole("link", { name: "Result 2" })).toHaveAttribute(
      "href",
      "/volumes/v-5",
    )
    expect(within(volume).getByText("Volume")).toBeInTheDocument()
    // Only the article's authors were looked up.
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "articles", where: { id: { in: [101] } } }),
    )
  })

  it("asks for no authors when no result is an article", async () => {
    ranks([1])
    payloadHas({ search: [row(1, { doc: { relationTo: "pages", value: 3 } })] })
    await renderPage({ q: "x" })
    expect(screen.getByText("Page")).toBeInTheDocument()
    expect(find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: "articles" }))
  })
})
