// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ADMIN_BAR_HINT_KEY } from "@/components/AdminBar/hint"

import {
  isAnswered,
  POPUP_KEY,
  rememberDismissed,
  rememberSubscribed,
} from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"

import { CAMPAIGNS_KEY, DAY_MS, isPutAway, rememberClosed, rememberDone } from "../memory"
import { isFromSearch, mayAsk, sectionOf, whenReading } from "../timing"

const DELAY_MS = 5_000

const newsletter: RunningCampaign = {
  id: 1,
  shows: "newsletter",
  audience: "signedOut",
  sections: ["home", "articles"],
  delaySeconds: DELAY_MS / 1000,
  cooldownDays: 30,
}
const message: RunningCampaign = {
  ...newsletter,
  id: 2,
  shows: "message",
  message: { heading: "Hello", button: { label: "Go", href: "/about", newTab: false } },
}

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ""
})

afterEach(() => {
  document.cookie = "pp-signed-in=; path=/; max-age=0"
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("sectionOf", () => {
  it.each([
    ["/", "home"],
    ["/articles", "articles"],
    ["/articles/a-story", "articles"],
    ["/volumes/12", "volumes"],
    ["/topics/courts/page/2", "topics"],
    ["/contributors/jane", "contributors"],
  ])("puts %s in %s", (path, section) => expect(sectionOf(path)).toBe(section))
  it.each(["/join", "/account", "/docs/home", "/search", "/privacy", "/articles-archive"])(
    "leaves %s out",
    (path) => expect(sectionOf(path)).toBeNull(),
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

const blockStorage = () => {
  for (const method of ["getItem", "setItem"] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error("blocked")
    })
  }
}

describe("the answer to the newsletter popup", () => {
  it("lasts the cooldown for a dismissal, and for good for a subscriber", () => {
    expect(isAnswered(30)).toBe(false)
    rememberDismissed(1000)
    expect(isAnswered(30, 1000 + 30 * DAY_MS - 1)).toBe(true)
    expect(isAnswered(30, 1000 + 30 * DAY_MS)).toBe(false)
    expect(isAnswered(60, 1000 + 30 * DAY_MS)).toBe(true)
    rememberSubscribed()
    expect(isAnswered(30, 1000 + 3000 * DAY_MS)).toBe(true)
  })

  it("asks again when what's stored makes no sense", () => {
    localStorage.setItem(POPUP_KEY, "nonsense")
    expect(isAnswered(30)).toBe(false)
  })

  it("never asks a reader whose storage is blocked", () => {
    blockStorage()
    expect(() => rememberSubscribed()).not.toThrow()
    expect(isAnswered(30)).toBe(true)
  })
})

describe("the answer to a campaign", () => {
  it("lasts the campaign's cooldown once closed", () => {
    expect(isPutAway(2, 7)).toBe(false)
    rememberClosed(2, 1000)
    expect(isPutAway(2, 7, 1000 + 7 * DAY_MS - 1)).toBe(true)
    expect(isPutAway(2, 7, 1000 + 7 * DAY_MS)).toBe(false)
  })

  it("lasts for good once the reader did what it asked", () => {
    rememberDone(2, 1000)
    expect(isPutAway(2, 7, 1000 + 3000 * DAY_MS)).toBe(true)
  })

  it("keeps every other campaign away for a day", () => {
    rememberClosed(2, 1000)
    expect(isPutAway(3, 7, 1000 + DAY_MS - 1)).toBe(true)
    expect(isPutAway(3, 7, 1000 + DAY_MS)).toBe(false)
  })

  it("remembers each campaign's answer beside the others'", () => {
    rememberDone(2, 1000)
    rememberClosed(3, 1000 + DAY_MS)
    expect(isPutAway(2, 7, 1000 + 300 * DAY_MS)).toBe(true)
  })

  it.each(["nonsense", "[]", '{"closed":4,"last":"x"}'])("asks when %s is stored", (stored) => {
    localStorage.setItem(CAMPAIGNS_KEY, stored)
    expect(isPutAway(2, 7)).toBe(false)
  })

  it("never asks a reader whose storage is blocked", () => {
    blockStorage()
    expect(() => rememberClosed(2)).not.toThrow()
    expect(isPutAway(2, 7)).toBe(true)
  })
})

describe("mayAsk", () => {
  const signedInByCookie = () => void (document.cookie = "pp-signed-in=1; path=/")
  // Staff who logged in with a password.
  const signedInByHint = () => localStorage.setItem(ADMIN_BAR_HINT_KEY, "1")

  it("asks a reader who isn't signed in", () => {
    expect(mayAsk(message)).toBe(true)
    expect(mayAsk({ ...message, audience: "everyone" })).toBe(true)
    expect(mayAsk({ ...message, audience: "signedIn" })).toBe(false)
  })

  it.each([
    ["a provider", signedInByCookie],
    ["a password", signedInByHint],
  ])("asks a reader signed in with %s only what's for them", (_, signIn) => {
    signIn()
    expect(mayAsk(message)).toBe(false)
    expect(mayAsk({ ...message, audience: "everyone" })).toBe(true)
    expect(mayAsk({ ...message, audience: "signedIn" })).toBe(true)
  })

  it("asks a subscriber about anything but the newsletter", () => {
    rememberSubscribed()
    expect(mayAsk(newsletter)).toBe(false)
    expect(mayAsk(message)).toBe(true)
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
    stop = whenReading([newsletter], onReady)
  })
  afterEach(() => stop())

  it("fires once after the delay, without any scrolling", () => {
    vi.advanceTimersByTime(DELAY_MS - 1)
    expect(onReady).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    scrollTo(far)
    vi.advanceTimersByTime(DELAY_MS)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("fires before the delay once the reader scrolls a screen", () => {
    vi.advanceTimersByTime(1000)
    scrollTo(far - 1)
    expect(onReady).not.toHaveBeenCalled()
    scrollTo(far)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("doesn't count where the page opened as scrolling", () => {
    scrollTo(far * 3)
    vi.advanceTimersByTime(1000)
    scrollTo(far * 3 + 10)
    expect(onReady).not.toHaveBeenCalled()
    scrollTo(far * 2)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("doesn't count time in a background tab", () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    vi.advanceTimersByTime(DELAY_MS * 2)
    expect(onReady).not.toHaveBeenCalled()
    visibility.mockReturnValue("visible")
    vi.advanceTimersByTime(DELAY_MS)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("holds off while the reader is typing or in another dialog", () => {
    document.body.innerHTML = "<input />"
    document.querySelector("input")!.focus()
    vi.advanceTimersByTime(DELAY_MS)
    document.body.innerHTML = '<div role="dialog"></div>'
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
    document.body.innerHTML = ""
    vi.advanceTimersByTime(1000)
    expect(onReady).toHaveBeenCalledTimes(1)
  })

  it("doesn't fire once the reader has answered in another tab", () => {
    rememberDismissed()
    vi.advanceTimersByTime(DELAY_MS)
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
  })

  it("doesn't fire after it's cancelled", () => {
    stop()
    vi.advanceTimersByTime(DELAY_MS)
    scrollTo(far)
    expect(onReady).not.toHaveBeenCalled()
  })

  describe("with several campaigns", () => {
    const begin = (...campaigns: RunningCampaign[]) => {
      stop()
      stop = whenReading(campaigns, onReady)
    }

    it("asks the first one that's for this reader", () => {
      rememberSubscribed()
      begin(newsletter, message)
      vi.advanceTimersByTime(DELAY_MS)
      expect(onReady).toHaveBeenCalledExactlyOnceWith(message)
    })

    it("waits out the first one's delay rather than asking the next", () => {
      const slow = { ...message, delaySeconds: 20 }
      begin(slow, newsletter)
      vi.advanceTimersByTime(19_000)
      expect(onReady).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1000)
      expect(onReady).toHaveBeenCalledExactlyOnceWith(slow)
    })
  })
})
