import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { MyArticle } from "../load"
import { MyArticlesList } from "../MyArticlesList"

const article = (overrides: Partial<MyArticle>): MyArticle => ({
  id: 1,
  title: "What the jobs report says",
  updatedAt: new Date().toISOString(),
  publishedAt: null,
  status: "draft",
  ...overrides,
})

describe("MyArticlesList", () => {
  it("links each article to its edit view, with its status", () => {
    render(
      <MyArticlesList
        adminRoute="/admin"
        articles={[
          article({ id: 4 }),
          article({ id: 5, title: "Senate math", status: "published" }),
        ]}
      />,
    )
    expect(screen.getByRole("link", { name: "What the jobs report says" })).toHaveAttribute(
      "href",
      "/admin/collections/articles/4",
    )
    const published = screen.getByRole("link", { name: "Senate math" }).closest("tr")
    if (!published) throw new Error("No row")
    expect(within(published).getByText("Published")).toBeInTheDocument()
    expect(screen.getByText("Draft")).toBeInTheDocument()
  })

  it("names an untitled draft", () => {
    render(<MyArticlesList adminRoute="/admin" articles={[article({ title: "" })]} />)
    expect(screen.getByRole("link", { name: "Untitled" })).toBeInTheDocument()
  })

  it("offers a new article, under the configured admin route", () => {
    render(<MyArticlesList adminRoute="/cms" articles={[]} />)
    expect(screen.getByRole("link", { name: "New article" })).toHaveAttribute(
      "href",
      "/cms/collections/articles/create",
    )
  })

  it("says what will show up when there's nothing yet", () => {
    render(<MyArticlesList adminRoute="/admin" articles={[]} />)
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    expect(
      screen.getByText("Articles you write or are credited on show up here."),
    ).toBeInTheDocument()
  })
})
