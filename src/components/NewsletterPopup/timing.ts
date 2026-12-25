import { readAdminBarHint } from "@/components/AdminBar/hint"
import { hasSignedInCookie } from "@/plugins/sso/signedInCookie"

import { isAnswered } from "./memory"

/** How long a reader looks at a page before the popup shows, unless they scroll a screen first. */
export const DELAY_MS = 5_000

const TICK_MS = 1_000

const READING_PAGE = /^\/(?:$|(?:articles|volumes|topics|contributors)(?:\/|$))/

/** Pages people come to read. Elsewhere (signing in, the help docs, search) it would be in the way. */
export const isReadingPage = (pathname: string): boolean => READING_PAGE.test(pathname)

const SEARCH_ENGINE =
  /^(?:www\.|m\.|search\.)*(?:google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com|brave\.com|yandex\.[a-z.]+|baidu\.com|startpage\.com|qwant\.com)$/

/**
 * Whether the reader came from a search result. Google ranks a page lower when a dialog covers
 * it for someone arriving from search, so the popup waits for their next page.
 */
export function isFromSearch(referrer: string): boolean {
  if (referrer.startsWith("android-app://com.google.android.googlequicksearchbox")) return true
  return URL.canParse(referrer) && SEARCH_ENGINE.test(new URL(referrer).hostname)
}

/** Whether to ask this reader at all. */
export const mayAsk = (): boolean =>
  !isAnswered() &&
  !hasSignedInCookie() &&
  // Staff who logged in with a password.
  !readAdminBarHint() &&
  // The admin's live preview.
  window.self === window.top

/** Whether the reader is in the middle of something: typing, or in a menu or another dialog. */
const isBusy = (): boolean =>
  document.activeElement?.matches("input, textarea, select, [contenteditable]") === true ||
  document.querySelector("[role=dialog], [role=menu], [role=listbox]") !== null

/**
 * Calls `onReady` once, when the reader has had the page in view for `DELAY_MS` or scrolled a
 * screen, whichever comes first. If they're busy then, it waits until they aren't. Returns what
 * cancels it.
 */
export function whenReading(onReady: () => void): () => void {
  let viewed = 0
  // Unset for the first tick: a page can open already scrolled, from the back button or a link
  // to a heading, and that isn't the reader scrolling.
  let start: number | null = null
  const cancelled = new AbortController()
  const stop = (): void => cancelled.abort()

  const check = (): void => {
    const scrolled = start !== null && Math.abs(window.scrollY - start) >= window.innerHeight
    if (viewed < DELAY_MS && !scrolled) return
    if (!mayAsk()) return stop()
    if (isBusy()) return
    stop()
    onReady()
  }
  const timer = setInterval(() => {
    start ??= window.scrollY
    if (document.visibilityState === "visible") viewed += TICK_MS
    check()
  }, TICK_MS)
  cancelled.signal.addEventListener("abort", () => clearInterval(timer))
  window.addEventListener("scroll", check, { passive: true, signal: cancelled.signal })
  return stop
}
