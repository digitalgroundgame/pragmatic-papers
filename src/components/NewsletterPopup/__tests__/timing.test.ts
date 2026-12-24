// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ADMIN_BAR_HINT_KEY } from "@/components/AdminBar/hint"

import {
  COOLDOWN_MS,
  isAnswered,
  POPUP_KEY,
  rememberDismissed,
  rememberSubscribed,
} from "../memory"
import { DELAY_MS, isFromSearch, isReadingPage, mayAsk, whenReading } from "../timing"

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ""
})

afterEach(() => {
  document.cookie = "pp-signed-in=; path=/; max-age=0"
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("isReadingPage", () => {
  it.each(["/", "/articles", "/articles/a-story", "/volumes/12", "/topics/courts/page/2"])(
    "asks on %s",
    (path) => expect(isReadingPage(path)).toBe(true),
  )
  it.each(["/join", "/account", "/docs/home", "/search", "/privacy", "/articles-archive"])(
    "doesn't ask on %s",
    (path) => expect(isReadingPage(path)).toBe(false),
  )
})

describe("isFromSearch", () => {
  it.each([
    "https://www.google.com/",
    "https://www.google.co.uk/",
    "https://www.bing.com/search?q=x",
    "https://duckduckgo.com/",
    "https://search.brave.com/",
    "android-app://com.google.android.googlequicksearchbox/",
  ])("knows %s", (referrer) => expect(isFromSearch(referrer)).toBe(true))
  it.each(["", "https://www.reddit.com/", "https://notgoogle.com/", "https://mail.google.com/"])(
    "leaves out %j",
    (referrer) => expect(isFromSearch(referrer)).toBe(false),
  )
})

describe("the reader's answer", () => {
  it("lasts 30 days for a dismissal, and for good for a subscriber", () => {
    expect(isAnswered()).toBe(false)
    rememberDismissed(1000)
    expect(isAnswered(1000 + COOLDOWN_MS - 1)).toBe(true)
    expect(isAnswered(1000 + COOLDOWN_MS)).toBe(false)
    rememberSubscribed()
    expect(isAnswered(1000 + COOLDOWN_MS * 100)).toBe(true)
  })

  it("asks again when what's stored makes no sense", () => {
    localStorage.setItem(POPUP_KEY, "nonsense")
    expect(isAnswered()).toBe(false)
  })

  it("never asks a reader whose storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    expect(() => rememberSubscribed()).not.toThrow()
    expect(isAnswered()).toBe(true)
  })
})

describe("mayAsk", () => {
  it("asks a reader who isn't signed in", () => {
    expect(mayAsk()).toBe(true)
  })
  it("leaves signed-in readers alone", () => {
    document.cookie = "pp-signed-in=1; path=/"
    expect(mayAsk()).toBe(false)
  })
  it("leaves staff who logged in with a password alone", () => {
    localStorage.setItem(ADMIN_BAR_HINT_KEY, "1")
    expect(mayAsk()).toBe(false)
  })
})

describe("whenReading", () => {
  const scrollTo = (y: number) => {
    Object.defineProperty(window, "scrollY", { value: y, configurable: true })
    window.dispatchEvent(new Event("scroll"))
  }
  const far = window.innerHeight
  const onReady = vi.fn()
  let stop: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    onReady.mockReset()
    scrollTo(0)
    stop = whenReading(onReady)
  })
  afterEach(() => stop())

  it("waits for both the delay and half a screen of scrolling, then fires once", () => {
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
    vi.advanceTimersByTime(DELAY_MS)
    scrollTo(10)
    expect(onReady).not.toHaveBeenCalled()
    scrollTo(far)
    scrollTo(far + 1)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("holds off while the reader is typing or in another dialog", () => {
    vi.advanceTimersByTime(DELAY_MS)
    document.body.innerHTML = "<input />"
    document.querySelector("input")!.focus()
    scrollTo(far)
    document.body.innerHTML = '<div role="dialog"></div>'
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
    document.body.innerHTML = ""
    scrollTo(far)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("doesn't fire once the reader has answered in another tab, or after it's cancelled", () => {
    vi.advanceTimersByTime(DELAY_MS)
    rememberDismissed()
    scrollTo(far)
    localStorage.clear()
    stop()
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
  })
})
