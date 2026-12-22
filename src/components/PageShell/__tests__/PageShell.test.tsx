import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { PageHeader, PageShell, ReadingColumn } from "../index"

afterEach(cleanup)

describe("PageShell", () => {
  it("is an article in the container, aligned to the start, by default", () => {
    render(<PageShell data-testid="shell">body</PageShell>)
    const shell = screen.getByTestId("shell")
    expect(shell.tagName).toBe("ARTICLE")
    expect(shell).toHaveClass("container", "space-y-6", "pb-16", "group/page")
    expect(shell).toHaveAttribute("data-align", "start")
  })

  it("centers when asked to", () => {
    render(<PageShell data-testid="shell" align="center" />)
    expect(screen.getByTestId("shell")).toHaveAttribute("data-align", "center")
  })

  it("renders the element it's asked for, with extra classes", () => {
    render(<PageShell as="div" className="pt-4" data-testid="shell" />)
    const shell = screen.getByTestId("shell")
    expect(shell.tagName).toBe("DIV")
    expect(shell).toHaveClass("container", "pt-4")
  })
})

describe("ReadingColumn", () => {
  it("narrows to the reading width, centered when the page is", () => {
    render(
      <ReadingColumn as="section" className="mt-2">
        text
      </ReadingColumn>,
    )
    const column = screen.getByText("text")
    expect(column.tagName).toBe("SECTION")
    expect(column).toHaveClass("max-w-2xl", "group-data-[align=center]/page:mx-auto", "mt-2")
  })
})

describe("PageHeader", () => {
  it("draws only the title when that's all it has", () => {
    const { container } = render(<PageHeader title="Topics" />)
    expect(screen.getByRole("heading", { level: 1, name: "Topics" })).toBeInTheDocument()
    expect(container.querySelectorAll("p")).toHaveLength(0)
  })

  it("puts the eyebrow above the title and the description and children below", () => {
    render(
      <PageHeader title="Courts" eyebrow="Topic" description="Judges and rulings">
        <span>12 articles</span>
      </PageHeader>,
    )
    const heading = screen.getByRole("heading", { level: 1, name: "Courts" })
    const eyebrow = screen.getByText("Topic")
    const description = screen.getByText("Judges and rulings")
    expect(eyebrow.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(heading.compareDocumentPosition(description)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(description).toHaveClass("text-muted-foreground")
    expect(screen.getByText("12 articles")).toBeInTheDocument()
  })
  it("sets a larger title size on the h1 when asked", () => {
    render(<PageHeader title="The Aftermath" titleClassName="text-6xl" />)
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-6xl")
  })
})
