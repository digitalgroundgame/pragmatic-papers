import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

// jsdom has no layout for Embla to measure, so a stand-in API keeps the selected slide and
// tells the carousel when it changes, as Embla's `select` event does.
const embla = vi.hoisted(() => {
  let selected = 0
  const listeners = new Set<() => void>()
  return {
    api: {
      selectedScrollSnap: () => selected,
      scrollTo: vi.fn((i: number) => {
        selected = i
        listeners.forEach((l) => l())
      }),
      canScrollPrev: () => true,
      canScrollNext: () => true,
      scrollPrev: vi.fn(),
      scrollNext: vi.fn(),
      on: (_event: string, l: () => void) => listeners.add(l),
      off: (_event: string, l: () => void) => listeners.delete(l),
    },
    reset() {
      selected = 0
      listeners.clear()
      this.api.scrollTo.mockClear()
    },
  }
})
vi.mock("embla-carousel-react", () => ({ default: () => [() => undefined, embla.api] }))

interface TimerArgs {
  playing: boolean
  enabled: boolean
  slideKey: number
  onDone: () => void
}
const timer = vi.hoisted(() => ({ last: undefined as unknown as TimerArgs }))
vi.mock("../useSlideTimer", () => ({
  useSlideTimer: (args: TimerArgs) => {
    timer.last = args
  },
}))

const ga = vi.hoisted(() => vi.fn())
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: ga }))

vi.mock("@/components/Media", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test stub, not real markup
  Media: ({ media }: { media: { alt: string } }) => <img alt={media.alt} />,
}))

import { Reel } from "../Reel"

const slides: RecommendedArticleCandidate[] = Array.from({ length: 5 }, (_, i) => ({
  slug: `story-${i + 1}`,
  title: `Story ${i + 1}`,
  metaImage: { id: i, alt: `Picture ${i + 1}` } as RecommendedArticleCandidate["metaImage"],
  metaDescription: i === 0 ? "The first one." : null,
  publishedAt: i === 0 ? "2026-12-01T00:00:00.000Z" : null,
  engagementScore: 5 - i,
}))

function stubReducedMotion(matches: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia
}

/** Puts the reel on screen, as the browser's IntersectionObserver would. */
function stubOnScreen(): void {
  window.IntersectionObserver = class {
    constructor(private callback: IntersectionObserverCallback) {}
    observe() {
      this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never)
    }
    disconnect = (): void => undefined
  } as unknown as typeof IntersectionObserver
}

const originalObserver = window.IntersectionObserver
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  embla.reset()
  ga.mockClear()
  stubReducedMotion(false)
  stubOnScreen()
})

afterEach(() => {
  cleanup()
  window.IntersectionObserver = originalObserver
  window.matchMedia = originalMatchMedia
})

const renderReel = (orientation: "vertical" | "horizontal" = "vertical") =>
  render(<Reel slides={slides} currentArticleSlug="current" orientation={orientation} />)

/** Says whether `:focus-visible` matches `el`, which jsdom never works out itself. */
function keyboardFocus(el: Element, visible: boolean): void {
  const matches = el.matches.bind(el)
  vi.spyOn(el, "matches").mockImplementation((selector) =>
    selector === ":focus-visible" ? visible : matches(selector),
  )
}

const segment = (n: number) => screen.getByRole("button", { name: new RegExp(`^Show ${n} of 5`) })

describe("Reel", () => {
  it("shows the first slide and hides the rest from assistive tech", () => {
    renderReel()
    expect(screen.getByRole("region", { name: "Articles to read next" })).toBeInTheDocument()
    expect(segment(1)).toHaveAttribute("aria-current", "true")
    expect(segment(2)).not.toHaveAttribute("aria-current")
    const links = screen.getAllByRole("link", { hidden: true })
    expect(links[0]).toHaveAttribute("href", "/articles/story-1")
    expect(links[0]!.closest("[aria-roledescription=slide]")).not.toHaveAttribute("aria-hidden")
    expect(links[1]!.closest("[aria-roledescription=slide]")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByText("The first one.")).toBeInTheDocument()
  })

  it("loads pictures only for the slide shown and its neighbours", () => {
    renderReel()
    const pictures = screen
      .getAllByRole("img", { hidden: true })
      .map((img) => img.getAttribute("alt"))
    expect(pictures).toEqual(["Picture 1", "Picture 2"])
  })

  it("wraps round with previous and next, and jumps with the segments", () => {
    renderReel()
    fireEvent.click(screen.getByRole("button", { name: "Previous article" }))
    expect(segment(5)).toHaveAttribute("aria-current", "true")
    // Next to the last loads the first's picture ahead.
    expect(screen.getAllByRole("img", { hidden: true }).map((i) => i.getAttribute("alt"))).toEqual([
      "Picture 1",
      "Picture 4",
      "Picture 5",
    ])
    fireEvent.click(screen.getByRole("button", { name: "Next article" }))
    expect(segment(1)).toHaveAttribute("aria-current", "true")
    fireEvent.click(segment(3))
    expect(segment(3)).toHaveAttribute("aria-current", "true")
    expect(embla.api.scrollTo).toHaveBeenLastCalledWith(2, false)
  })

  it("plays while on screen, and holds while pointed at or focused", () => {
    renderReel()
    expect(timer.last.playing).toBe(true)
    const region = screen.getByRole("region", { name: "Articles to read next" })
    fireEvent.pointerEnter(region)
    expect(timer.last.playing).toBe(false)
    fireEvent.pointerLeave(region)
    expect(timer.last.playing).toBe(true)
    // Keyboard focus, which `:focus-visible` matches (jsdom never does).
    keyboardFocus(segment(2), true)
    fireEvent.focus(segment(2))
    expect(timer.last.playing).toBe(false)
    // Focus moving within the reel keeps it held; leaving it lets it play.
    fireEvent.blur(segment(2), { relatedTarget: segment(3) })
    expect(timer.last.playing).toBe(false)
    fireEvent.blur(segment(3), { relatedTarget: document.body })
    expect(timer.last.playing).toBe(true)
  })

  it("isn't held by the focus a click leaves on its buttons", () => {
    renderReel()
    const next = screen.getByRole("button", { name: "Next article" })
    keyboardFocus(next, false)
    fireEvent.focus(next)
    expect(timer.last.playing).toBe(true)
  })

  it("keeps focus on the slides when arrow keys move between them", () => {
    renderReel()
    const first = screen.getAllByRole("link", { hidden: true })[0]!
    act(() => first.focus())
    fireEvent.keyDown(first, { key: "ArrowRight" })
    expect(document.activeElement).toHaveAttribute("href", "/articles/story-2")
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" })
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" })
    expect(document.activeElement).toHaveAttribute("href", "/articles/story-5")
    // Other keys are left alone.
    fireEvent.keyDown(document.activeElement!, { key: "Enter" })
    expect(segment(5)).toHaveAttribute("aria-current", "true")
  })

  it("pauses and plays with its button", () => {
    renderReel()
    fireEvent.click(screen.getByRole("button", { name: "Pause" }))
    expect(timer.last.playing).toBe(false)
    expect(timer.last.enabled).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Play" }))
    expect(timer.last.playing).toBe(true)
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument()
  })

  it("plays through once, then rests on the first until asked to play again", () => {
    renderReel()
    for (let i = 0; i < 4; i++) act(() => timer.last.onDone())
    expect(segment(5)).toHaveAttribute("aria-current", "true")
    expect(timer.last.enabled).toBe(true)
    act(() => timer.last.onDone())
    expect(segment(1)).toHaveAttribute("aria-current", "true")
    expect(timer.last.enabled).toBe(false)
    expect(timer.last.playing).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Play" }))
    expect(timer.last.enabled).toBe(true)
    expect(timer.last.playing).toBe(true)
  })

  it("never moves for readers who ask for reduced motion", () => {
    stubReducedMotion(true)
    renderReel()
    expect(timer.last.enabled).toBe(false)
    expect(timer.last.playing).toBe(false)
    expect(screen.queryByRole("button", { name: /^(Pause|Play)$/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Next article" }))
    // Jumps rather than scrolls.
    expect(embla.api.scrollTo).toHaveBeenLastCalledWith(1, true)
  })

  it("reports which article a reader opens", () => {
    renderReel("horizontal")
    const slide = screen.getAllByRole("group", { hidden: true })[0]!
    // jsdom can't navigate; the click is all this checks.
    document.addEventListener("click", (e) => e.preventDefault(), { once: true })
    fireEvent.click(within(slide).getByRole("link"))
    expect(ga).toHaveBeenCalledWith("event", "newsreel_click", {
      source_slug: "current",
      target_slug: "story-1",
      position: 1,
    })
  })

  it("draws a gradient for a slide without a picture", () => {
    render(
      <Reel
        slides={[{ ...slides[0]!, metaImage: null }]}
        currentArticleSlug="current"
        orientation="vertical"
      />,
    )
    expect(screen.queryByRole("img", { hidden: true })).not.toBeInTheDocument()
  })
})
