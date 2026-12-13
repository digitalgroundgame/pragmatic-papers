import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FootnoteList, MIN_HIDDEN, PREVIEW_NARROW, PREVIEW_WIDE } from ".."

const footnotes = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    note: `Source number ${i + 1}.`,
    attributionEnabled: false,
  }))

const trigger = () => screen.getByRole("button", { name: /sources/i })
const note = (index: number) => document.getElementById(`footnote-${index}`)
const item = (index: number) => note(index)?.closest("li")
const fade = () => document.querySelector("[data-slot='footnote-list-fade']")

// jsdom has no layout, so no scrollIntoView; and no CSS, so the phone-only hiding is
// asserted by its classes here and seen in the stories.
const scrollIntoView = vi.fn()
const wideScreen = (matches: boolean) =>
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches } as MediaQueryList)

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  window.history.replaceState(null, "", "/")
  scrollIntoView.mockReset()
  vi.restoreAllMocks()
})

const LONG = PREVIEW_WIDE + MIN_HIDDEN + 3 // 12

describe("FootnoteList", () => {
  it("shows a short list whole, with no toggle", () => {
    const count = PREVIEW_NARROW + MIN_HIDDEN - 1
    render(<FootnoteList footnotes={footnotes(count)} />)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(item(count)).not.toHaveClass("max-md:hidden")
    expect(fade()).not.toBeInTheDocument()
  })

  it("previews fewer sources on phones than on wider screens", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    expect(item(PREVIEW_NARROW)).not.toHaveAttribute("data-preview")
    expect(item(PREVIEW_NARROW + 1)).toHaveAttribute("data-preview", "wide")
    expect(item(PREVIEW_NARROW + 1)).toHaveClass("max-md:hidden")
    expect(item(PREVIEW_WIDE)).toBeVisible()
    expect(item(PREVIEW_WIDE + 1)).toBeInTheDocument()
    expect(item(PREVIEW_WIDE + 1)).not.toBeVisible()
    expect(trigger()).toHaveTextContent(`Show all ${LONG} sources`)
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("numbers the hidden sources on from the wide preview", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    const lists = screen.getAllByRole("list", { hidden: true })
    expect(lists).toHaveLength(2)
    expect(lists[1]).toHaveAttribute("start", String(PREVIEW_WIDE + 1))
  })

  it("keeps the toggle for phones only when wide screens would hide too few", () => {
    const count = PREVIEW_WIDE + MIN_HIDDEN - 1
    render(<FootnoteList footnotes={footnotes(count)} />)
    expect(screen.getAllByRole("list", { hidden: true })).toHaveLength(1)
    expect(item(count)).toHaveAttribute("data-preview", "wide")
    expect(trigger().parentElement).toHaveClass("md:hidden")
    expect(fade()).toHaveClass("md:hidden")
  })

  it("opens and closes from the toggle", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(trigger()).toHaveTextContent("Show fewer sources")
    expect(note(LONG)).toBeVisible()
    const panel = note(LONG)?.closest("[data-slot='collapsible-content']")
    expect(trigger()).toHaveAttribute("aria-controls", panel?.id)
    expect(trigger().closest("[data-slot='collapsible']")).toHaveAttribute("data-open")

    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("fades the preview out only while the rest are hidden", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    expect(fade()).toHaveAttribute("aria-hidden", "true")
    expect(fade()).not.toHaveClass("opacity-0")
    fireEvent.click(trigger())
    expect(fade()).toHaveClass("opacity-0")
  })

  const linkTo = (index: number, count = LONG) =>
    render(
      <>
        <a href={`#footnote-${index}`}>[{index}]</a>
        <FootnoteList footnotes={footnotes(count)} />
      </>,
    )

  it("opens when a link in the text points at a hidden source", () => {
    linkTo(9)
    fireEvent.click(screen.getByRole("link", { name: "[9]" }))
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(note(9)).toBeVisible()
  })

  it("leaves the list closed for a link to a source every width previews", () => {
    linkTo(2)
    fireEvent.click(screen.getByRole("link", { name: "[2]" }))
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("opens on phones for a link to a source only wider screens preview", () => {
    wideScreen(false)
    linkTo(PREVIEW_NARROW + 1)
    fireEvent.click(screen.getByRole("link", { name: `[${PREVIEW_NARROW + 1}]` }))
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
  })

  it("leaves the list closed on wider screens for a source they preview", () => {
    wideScreen(true)
    linkTo(PREVIEW_NARROW + 1)
    fireEvent.click(screen.getByRole("link", { name: `[${PREVIEW_NARROW + 1}]` }))
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("opens when the page loads at a hidden source's anchor", () => {
    window.history.replaceState(null, "", "/#footnote-11")
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.contexts[0]).toBe(note(11))
  })

  it("opens when the hash changes to a hidden source", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    act(() => {
      window.history.replaceState(null, "", "/#footnote-7")
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(scrollIntoView.mock.contexts[0]).toBe(note(7))
  })
})
