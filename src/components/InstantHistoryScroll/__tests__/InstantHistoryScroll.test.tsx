import { act, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { InstantHistoryScroll, RESTORE_WINDOW_MS } from ".."

function navigate(navigation: EventTarget, navigationType: string): void {
  const event = Object.assign(new Event("navigate"), { navigationType })
  act(() => {
    navigation.dispatchEvent(event)
  })
}

const scrollBehavior = () => document.documentElement.style.scrollBehavior

describe("InstantHistoryScroll", () => {
  let navigation: EventTarget

  beforeEach(() => {
    vi.useFakeTimers()
    navigation = new EventTarget()
    Object.defineProperty(window, "navigation", { configurable: true, value: navigation })
  })

  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(window, "navigation")
    document.documentElement.style.removeProperty("scroll-behavior")
  })

  it("turns smooth scrolling off on Back or Forward, then back on", () => {
    render(<InstantHistoryScroll />)
    navigate(navigation, "traverse")
    expect(scrollBehavior()).toBe("auto")

    act(() => {
      vi.advanceTimersByTime(RESTORE_WINDOW_MS - 1)
    })
    expect(scrollBehavior()).toBe("auto")
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(scrollBehavior()).toBe("")
  })

  it("restarts the window on a second Back", () => {
    render(<InstantHistoryScroll />)
    navigate(navigation, "traverse")
    act(() => {
      vi.advanceTimersByTime(RESTORE_WINDOW_MS - 100)
    })
    navigate(navigation, "traverse")
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(scrollBehavior()).toBe("auto")
  })

  it("leaves link navigations and reloads to the page's own scrolling", () => {
    render(<InstantHistoryScroll />)
    navigate(navigation, "push")
    navigate(navigation, "reload")
    expect(scrollBehavior()).toBe("")
  })

  it("stops listening and restores smooth scrolling when unmounted", () => {
    const { unmount } = render(<InstantHistoryScroll />)
    navigate(navigation, "traverse")
    unmount()
    expect(scrollBehavior()).toBe("")
    navigate(navigation, "traverse")
    expect(scrollBehavior()).toBe("")
  })

  it("does nothing without the Navigation API", () => {
    Reflect.deleteProperty(window, "navigation")
    expect(() => render(<InstantHistoryScroll />)).not.toThrow()
    expect(scrollBehavior()).toBe("")
  })
})
