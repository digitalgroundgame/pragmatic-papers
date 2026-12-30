import { cleanup, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { Pagination } from "../index"

afterEach(() => {
  cleanup()
})

describe("Pagination", () => {
  const Component = Pagination

  it("renders nothing for a single page of results", () => {
    const { container } = render(<Component page={1} totalPages={1} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("renders nothing when Payload reports no page", () => {
    const { container } = render(<Component page={undefined} totalPages={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("renders page links when there is more than one page", () => {
    render(<Component page={1} totalPages={3} />)
    expect(screen.getByRole("navigation")).toBeInTheDocument()
  })

  it("links later pages under the listing's path, and the first page at it", () => {
    render(<Component basePath="/topics/economy" page={2} totalPages={3} />)
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute("href", "/topics/economy")
    expect(screen.getByRole("link", { name: "3" })).toHaveAttribute(
      "href",
      "/topics/economy/page/3",
    )
  })

  it("builds its links however a listing without page paths asks", () => {
    render(<Component buildHref={(page) => `/search?q=x&p=${page}`} page={1} totalPages={3} />)
    expect(screen.getByRole("link", { name: "2" })).toHaveAttribute("href", "/search?q=x&p=2")
  })
})
