import { cleanup, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it } from "vitest"

import { Sources } from "@/plugins/interactives/Sources"

afterEach(cleanup)

describe("Sources", () => {
  it("lists the sources and renders the action it's given", () => {
    render(
      <Sources
        sources={[
          { id: "a", link: { type: "custom", url: "https://example.com/a", label: "Census" } },
          { id: "b", link: { type: "custom", url: "https://example.com/b", label: "FEC" } },
        ]}
        action={<button type="button">Download PNG</button>}
      />,
    )
    expect(screen.getByText(/Sources:/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Census" })).toHaveAttribute(
      "href",
      "https://example.com/a",
    )
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeInTheDocument()
  })

  it("has no action of its own", () => {
    render(<Sources sources={[]} />)
    expect(screen.queryByRole("button", { name: /download/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/Source/)).not.toBeInTheDocument()
  })
})
