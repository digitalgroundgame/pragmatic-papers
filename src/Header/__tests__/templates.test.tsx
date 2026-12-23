import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

let pathname: string | null = "/"
vi.mock("next/navigation", () => ({ usePathname: () => pathname }))

import {
  FooterTemplateSwitch,
  HEADER_TEMPLATES,
  type HeaderTemplate,
  HeaderTemplateSwitch,
  headerTemplateFor,
} from "../templates"

describe("headerTemplateFor", () => {
  it("gives the docs the minimal header, and their pages under /docs too", () => {
    expect(headerTemplateFor("/docs")).toBe("minimal")
    expect(headerTemplateFor("/docs/whats-new")).toBe("minimal")
    expect(headerTemplateFor("/docs/getting-started")).toBe("minimal")
  })

  it("gives the Join page the thin header", () => {
    expect(headerTemplateFor("/join")).toBe("thin")
  })

  it("gives every other route the default header", () => {
    expect(headerTemplateFor("/")).toBe("default")
    expect(headerTemplateFor("/articles/something")).toBe("default")
    // A sibling that only starts with the same letters isn't under /docs.
    expect(headerTemplateFor("/docsearch")).toBe("default")
    expect(headerTemplateFor(null)).toBe("default")
  })
})

describe("FooterTemplateSwitch", () => {
  const templates = { default: <footer>Full</footer>, thin: <footer>Thin</footer> }

  it.each([
    ["/", "Full"],
    ["/docs", "Full"],
    ["/join", "Thin"],
  ])("gives %s the %s footer", (path, text) => {
    pathname = path
    render(<FooterTemplateSwitch templates={templates} />)
    expect(screen.getByRole("contentinfo")).toHaveTextContent(text)
  })
})

describe("a route with the none template", () => {
  // No route wears it yet, so the test adds one.
  const routes = HEADER_TEMPLATES as { path: string; template: HeaderTemplate }[]
  beforeEach(() => void routes.push({ path: "/bare", template: "none" }))
  afterEach(() => void routes.pop())

  it("has neither a header nor a footer", () => {
    pathname = "/bare"
    const { container } = render(
      <>
        <HeaderTemplateSwitch templates={{ default: "H", minimal: "H", thin: "H" }} />
        <FooterTemplateSwitch templates={{ default: "F", thin: "F" }} />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})

describe("HeaderTemplateSwitch", () => {
  const templates = {
    default: <header>Default header</header>,
    minimal: <header>Minimal header</header>,
    thin: <header>Thin header</header>,
  }

  it("renders only the current route's template, and swaps it on navigation", () => {
    pathname = "/articles"
    const { rerender } = render(<HeaderTemplateSwitch templates={templates} />)
    expect(screen.getByText("Default header")).toBeInTheDocument()
    expect(screen.queryByText("Minimal header")).not.toBeInTheDocument()

    pathname = "/docs/whats-new"
    rerender(<HeaderTemplateSwitch templates={templates} />)
    expect(screen.getByText("Minimal header")).toBeInTheDocument()
    expect(screen.queryByText("Default header")).not.toBeInTheDocument()

    pathname = "/join"
    rerender(<HeaderTemplateSwitch templates={templates} />)
    expect(screen.getByRole("banner")).toHaveTextContent("Thin header")
  })
})
