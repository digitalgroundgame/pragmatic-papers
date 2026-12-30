import { act, fireEvent, render, screen } from "@testing-library/react"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FootnoteList, MIN_HIDDEN, PREVIEW_NARROW, PREVIEW_WIDE } from ".."
import { SOURCE_TOOLTIP_DELAY } from "../SourceTooltip"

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
    expect(item(PREVIEW_NARROW)).not.toHaveAttribute("hidden")
    // Phone-only and everywhere-hidden sources are hidden the same way, until found.
    expect(item(PREVIEW_NARROW + 1)).toHaveAttribute("hidden", "until-found")
    expect(item(PREVIEW_NARROW + 1)).toHaveAttribute("data-hidden", "phones")
    expect(item(PREVIEW_NARROW + 1)).toHaveClass("md:[content-visibility:visible]")
    expect(item(PREVIEW_WIDE + 1)).toHaveAttribute("hidden", "until-found")
    expect(item(PREVIEW_WIDE + 1)).toHaveAttribute("data-hidden", "all")
    expect(item(PREVIEW_WIDE + 1)).not.toHaveClass("md:[content-visibility:visible]")
    expect(document.querySelector("li:not([hidden])[data-hidden]")).not.toBeInTheDocument()
    expect(trigger()).toHaveTextContent(`Show all ${LONG} sources`)
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
  })

  it("hides the hidden sources by class until it can mark them until-found", () => {
    // React writes `hidden` only as a boolean, so the server's markup can't say `until-found`.
    const html = renderToString(<FootnoteList footnotes={footnotes(LONG)} />)
    const page = document.createElement("div")
    page.innerHTML = html
    expect(page.querySelector("[data-pending]")).toHaveClass("group/list")
    expect(page.querySelector("li[hidden]")).not.toBeInTheDocument()
    const sources = page.querySelectorAll("li")
    expect(sources[PREVIEW_NARROW]).toHaveClass("max-md:group-data-pending/list:hidden")
    expect(sources[PREVIEW_WIDE]).toHaveClass("group-data-pending/list:hidden")

    render(<FootnoteList footnotes={footnotes(LONG)} />)
    expect(document.querySelector("[data-pending]")).not.toBeInTheDocument()
  })

  it("keeps every source in one list", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    const [list, ...others] = screen.getAllByRole("list", { hidden: true })
    expect(others).toHaveLength(0)
    expect(list?.children).toHaveLength(LONG)
  })

  it("keeps the toggle for phones only when wide screens would hide too few", () => {
    const count = PREVIEW_WIDE + MIN_HIDDEN - 1
    render(<FootnoteList footnotes={footnotes(count)} />)
    expect(item(count)).toHaveAttribute("data-hidden", "phones")
    expect(trigger().parentElement).toHaveClass("md:hidden")
    expect(fade()).toHaveClass("md:hidden")
  })

  it("opens and closes from the toggle", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(trigger()).toHaveTextContent("Show fewer sources")
    expect(note(LONG)).toBeVisible()
    expect(document.querySelector("li[hidden]")).not.toBeInTheDocument()
    const list = item(LONG)?.closest("ol")?.parentElement
    expect(trigger()).toHaveAttribute("aria-controls", list?.id)
    expect(trigger().closest("[data-slot='collapsible']")).toHaveAttribute("data-open")

    fireEvent.click(trigger())
    expect(trigger()).toHaveAttribute("aria-expanded", "false")
    expect(item(PREVIEW_NARROW + 1)).toHaveAttribute("hidden", "until-found")
    expect(item(LONG)).toHaveAttribute("hidden", "until-found")
  })

  it("stays closed when the browser reveals a source wider screens already show", () => {
    vi.useFakeTimers()
    try {
      wideScreen(true)
      render(<FootnoteList footnotes={footnotes(LONG)} />)
      const shown = item(PREVIEW_NARROW + 1)!
      // A link to #footnote-5 on a desktop: the browser reveals it by its attribute.
      act(() => {
        shown.dispatchEvent(new Event("beforematch", { bubbles: true }))
      })
      shown.removeAttribute("hidden")
      expect(trigger()).toHaveAttribute("aria-expanded", "false")
      act(() => {
        vi.runAllTimers()
      })
      expect(shown).toHaveAttribute("hidden", "until-found")
    } finally {
      vi.useRealTimers()
    }
  })

  it("opens when find in page reveals a hidden source, and hides it again on closing", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    const found = item(PREVIEW_NARROW + 1)!
    // What the browser does for a match: reveal the source, then tell the page.
    found.removeAttribute("hidden")
    act(() => {
      found.dispatchEvent(new Event("beforematch", { bubbles: true }))
    })
    expect(trigger()).toHaveAttribute("aria-expanded", "true")
    expect(note(LONG)).toBeVisible()

    fireEvent.click(trigger())
    expect(found).toHaveAttribute("hidden", "until-found")
  })

  it("fades the hidden sources in at once, and leaves what each width shows still", () => {
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    const fadeIn = "motion-safe:group-data-open/sources:fade-in"
    expect(item(PREVIEW_NARROW)).not.toHaveClass(fadeIn)
    for (const index of [PREVIEW_WIDE + 1, LONG]) {
      expect(item(index)).toHaveClass(fadeIn)
      expect(item(index)).not.toHaveAttribute("style")
    }
    // Wider screens already show the phone-only sources, so only phones fade them in.
    expect(item(PREVIEW_NARROW + 1)).not.toHaveClass(fadeIn)
    expect(item(PREVIEW_NARROW + 1)).toHaveClass(
      "motion-safe:max-md:group-data-open/sources:fade-in",
    )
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

  it("opens when the page loads at a hidden source's anchor, before scrolling to it", async () => {
    window.history.replaceState(null, "", "/#footnote-11")
    const expandedWhenScrolled: (string | null)[] = []
    scrollIntoView.mockImplementation(() => {
      expandedWhenScrolled.push(trigger().getAttribute("aria-expanded"))
    })
    render(<FootnoteList footnotes={footnotes(LONG)} />)
    await act(() => Promise.resolve())
    expect(expandedWhenScrolled).toEqual(["true"])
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

describe("FootnoteList — links back to the text", () => {
  const citations = {
    1: ["footnote-ref-1", "footnote-ref-1b", "footnote-ref-1c"],
    2: ["footnote-ref-2"],
  }

  it("links a source's number to its first citation", () => {
    render(<FootnoteList footnotes={footnotes(3)} citations={citations} />)
    expect(screen.getByRole("link", { name: "Back to footnote 2 in the text" })).toHaveAttribute(
      "href",
      "#footnote-ref-2",
    )
    // Source 3 is never cited, so its number links nowhere.
    expect(
      screen.queryByRole("link", { name: "Back to footnote 3 in the text" }),
    ).not.toBeInTheDocument()
    expect(item(3)).toHaveTextContent(/^3/)
  })

  it("letters each citation of a source cited more than once", () => {
    render(<FootnoteList footnotes={footnotes(3)} citations={citations} />)
    const letters = ["a", "b", "c"].map((letter) =>
      screen.getByRole("link", { name: `Back to citation ${letter} of footnote 1` }),
    )
    expect(letters.map((link) => link.getAttribute("href"))).toEqual([
      "#footnote-ref-1",
      "#footnote-ref-1b",
      "#footnote-ref-1c",
    ])
    expect(
      screen.queryByRole("link", { name: /Back to citation . of footnote 2/ }),
    ).not.toBeInTheDocument()
  })

  it("sends the number back to the citation the reader came from", () => {
    render(
      <>
        <sup id="footnote-ref-1b">
          <a href="#footnote-1">1</a>
        </sup>
        <FootnoteList footnotes={footnotes(3)} citations={citations} />
      </>,
    )
    const back = screen.getByRole<HTMLAnchorElement>("link", {
      name: "Back to footnote 1 in the text",
    })
    fireEvent.click(back)
    expect(back.hash).toBe("#footnote-ref-1")

    fireEvent.click(screen.getByRole("link", { name: "1" }))
    fireEvent.click(back)
    expect(back.hash).toBe("#footnote-ref-1b")
  })
})

describe("FootnoteList — source links", () => {
  it("names the site a source links to, with the full address after a long hover", async () => {
    render(
      <FootnoteList
        footnotes={[
          {
            index: 1,
            note: "Roll call.",
            attributionEnabled: true,
            link: { type: "custom", url: "https://www.senate.gov/legislative/votes.htm" },
          },
        ]}
      />,
    )
    const link = screen.getByRole("link", { name: "senate.gov" })
    expect(link).toHaveAttribute("href", "https://www.senate.gov/legislative/votes.htm")
    expect(link).not.toHaveAttribute("title")

    vi.useFakeTimers()
    try {
      // The trigger is the span around the chip.
      const chip = link.parentElement!
      fireEvent.pointerEnter(chip, { pointerType: "mouse" })
      fireEvent.mouseEnter(chip)
      fireEvent.mouseMove(chip)
      await act(async () => {
        vi.advanceTimersByTime(SOURCE_TOOLTIP_DELAY - 100)
      })
      expect(
        screen.queryByText("https://www.senate.gov/legislative/votes.htm"),
      ).not.toBeInTheDocument()
      await act(async () => {
        vi.advanceTimersByTime(200)
      })
      expect(screen.getByText("https://www.senate.gov/legislative/votes.htm")).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
