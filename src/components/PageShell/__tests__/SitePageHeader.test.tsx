import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { landscapeImage } from "@/stories/fixtures/media"
import { createHeadingNode, createParagraph, createRichText } from "@/utilities/lexical"

vi.mock("server-only", () => ({}))

import { SitePageHeader } from "../SitePageHeader"

afterEach(cleanup)

describe("a site page's header", () => {
  it("shows the route's own title and line while there's no page", () => {
    render(<SitePageHeader title="Topics" description="Browse all topics" />)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Topics")
    expect(screen.getByText("Browse all topics")).toBeInTheDocument()
  })

  it("shows the page's hero text, its h1 the page's only one", () => {
    const richText = createRichText([
      createHeadingNode("Every topic", "h1"),
      createParagraph("What we write about."),
    ])
    render(
      <SitePageHeader
        hero={{ type: "pageHero", richText }}
        title="Topics"
        description="Browse all topics"
      />,
    )
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Every topic")
    expect(screen.getByText("What we write about.")).toBeInTheDocument()
    expect(screen.queryByText("Browse all topics")).not.toBeInTheDocument()
  })

  it("keeps a hidden h1 when the hero text has none", () => {
    render(
      <SitePageHeader
        hero={{ type: "pageHero", richText: createRichText([createParagraph("Intro.")]) }}
        title="Topics"
      />,
    )
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("sr-only")
  })

  it("falls back to the title for a page with no hero", () => {
    render(<SitePageHeader hero={{ type: "none" }} title="Topics" description="Browse" />)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Topics")
    expect(screen.queryByText("Browse")).not.toBeInTheDocument()
  })

  const text = createRichText([createHeadingNode("Every topic", "h1")])
  const links = [
    { id: "a", link: { type: "custom" as const, url: "/volumes", label: "Read the volumes" } },
    {
      id: "b",
      link: {
        type: "custom" as const,
        url: "/about",
        label: "About us",
        variant: "outline" as const,
      },
    },
  ]

  it("draws the hero's links as buttons under its text", () => {
    render(<SitePageHeader hero={{ type: "pageHero", richText: text, links }} title="Topics" />)
    expect(screen.getByRole("link", { name: "Read the volumes" })).toHaveAttribute(
      "href",
      "/volumes",
    )
    expect(screen.getByRole("link", { name: "About us" })).toHaveAttribute("href", "/about")
  })

  it("draws the links under the title when the hero has no text", () => {
    render(<SitePageHeader hero={{ type: "lowImpact", links }} title="Topics" />)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Topics")
    expect(screen.getByRole("link", { name: "About us" })).toBeInTheDocument()
  })

  it.each(["highImpact", "mediumImpact"] as const)("draws a %s hero's media", (type) => {
    render(<SitePageHeader hero={{ type, richText: text, media: landscapeImage }} title="Topics" />)
    expect(screen.getByRole("img", { name: "Mountains at sunset" })).toBeInTheDocument()
  })

  it("puts the media above the title, as an article does", () => {
    render(
      <SitePageHeader
        hero={{ type: "mediumImpact", richText: text, media: landscapeImage }}
        title="T"
      />,
    )
    const image = screen.getByRole("img", { name: "Mountains at sunset" })
    const heading = screen.getByRole("heading", { level: 1 })
    expect(image.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("leaves out media a hero type doesn't offer, or that isn't loaded", () => {
    const { rerender } = render(
      <SitePageHeader
        hero={{ type: "pageHero", richText: text, media: landscapeImage }}
        title="T"
      />,
    )
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
    rerender(
      <SitePageHeader hero={{ type: "mediumImpact", richText: text, media: 42 }} title="T" />,
    )
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("draws nothing from the hero when its type is None", () => {
    render(<SitePageHeader hero={{ type: "none", links, media: landscapeImage }} title="Topics" />)
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })
})
