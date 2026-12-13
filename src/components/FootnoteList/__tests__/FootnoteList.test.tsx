import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FootnoteList, PREVIEW_COUNT } from ".."

const footnotes = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    note: `Source number ${i + 1}.`,
    attributionEnabled: false,
  }))

const trigger = () => screen.getByRole("button", { name: /sources/i })
const note = (index: number) => document.getElementById(`footnote-${index}`)

// jsdom has no layout, so no scrollIntoView.
const scrollIntoView = vi.fn()

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  window.history.replaceState(null, "", "/")
  scrollIntoView.mockReset()
})

describe("FootnoteList", () => {
  it("shows a short list whole, with no toggle", () => {
    render(<FootnoteList footnotes={footnotes(PREVIEW_COUNT + 2)} />)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(note(PREVIEW_COUNT + 2)).toBeVisible()
  })

  it("collapses from six sources, the preview's three plus three more", () => {
    render(<FootnoteList footnotes={footnotes(6)} />)
    expect(trigger()).toHaveTextContent("Show all 6 sources")
    expect(note(3)).toBeVisible()
    expect(note(4)).not.toBeVisible()
  })

  it("previews the first sources and keeps the rest in the page, hidden", () => {
    render(<FootnoteList footnotes={footnotes(12)} />)
    expect(note(PREVIEW_COUNT)).toBeVisible()
    expect(note(PREVIEW_COUNT + 1)).toBeInTheDocument()
    expect(note(PREVIEW_COUNT + 1)).not.toBeVisible()
    expect(trigger()).toHaveTextContent("Show all 12 sources")
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("numbers the hidden sources on from the preview", () => {
    render(<FootnoteList footnotes={footnotes(12)} />)
    const lists = screen.getAllByRole("list", { hidden: true })
    expect(lists).toHaveLength(2)
    expect(lists[1]).toHaveAttribute("start", String(PREVIEW_COUNT + 1))
  })

  it("opens and closes from the toggle", () => {
    render(<FootnoteList footnotes={footnotes(12)} />)
    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(trigger()).toHaveTextContent("Show fewer sources")
    expect(note(12)).toBeVisible()
    const panel = note(12)?.closest("[data-slot='collapsible-content']")
    expect(trigger()).toHaveAttribute("aria-controls", panel?.id)

    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("fades the preview out only while the rest are hidden", () => {
    const { container } = render(<FootnoteList footnotes={footnotes(12)} />)
    const fade = container.querySelector("[data-slot='footnote-list-fade']")
    expect(fade).toHaveAttribute("aria-hidden", "true")
    expect(fade).not.toHaveClass("opacity-0")
    fireEvent.click(trigger())
    expect(fade).toHaveClass("opacity-0")
  })

  it("draws no fade under a short list", () => {
    const { container } = render(<FootnoteList footnotes={footnotes(PREVIEW_COUNT + 2)} />)
    expect(container.querySelector("[data-slot='footnote-list-fade']")).not.toBeInTheDocument()
  })

  it("opens when a link in the text points at a hidden source", () => {
    render(
      <>
        <a href="#footnote-9">[9]</a>
        <FootnoteList footnotes={footnotes(12)} />
      </>,
    )
    fireEvent.click(screen.getByRole("link", { name: "[9]" }))
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(note(9)).toBeVisible()
  })

  it("leaves the list closed for a link to a source in the preview", () => {
    render(
      <>
        <a href="#footnote-2">[2]</a>
        <FootnoteList footnotes={footnotes(12)} />
      </>,
    )
    fireEvent.click(screen.getByRole("link", { name: "[2]" }))
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("opens when the page loads at a hidden source's anchor", () => {
    window.history.replaceState(null, "", "/#footnote-11")
    render(<FootnoteList footnotes={footnotes(12)} />)
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.contexts[0]).toBe(note(11))
  })

  it("opens when the hash changes to a hidden source", () => {
    render(<FootnoteList footnotes={footnotes(12)} />)
    act(() => {
      window.history.replaceState(null, "", "/#footnote-7")
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(scrollIntoView.mock.contexts[0]).toBe(note(7))
  })
})
