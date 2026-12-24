import { readAdminBarHint } from "@/components/AdminBar/hint"
import { hasSignedInCookie } from "@/plugins/sso/signedInCookie"

import { isAnswered } from "./memory"

/** How long a reader is on a page before the popup may show. */
export const DELAY_MS = 10_000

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
 * Calls `onReady` once, at the first scroll after `DELAY_MS` that finds the reader at least half
 * a screen down the page and not busy. Returns what cancels it.
 */
export function whenReading(onReady: () => void): () => void {
  let waited = false
  const timer = setTimeout(() => {
    waited = true
  }, DELAY_MS)
  const cancelled = new AbortController()
  const stop = (): void => {
    clearTimeout(timer)
    cancelled.abort()
  }
  const check = (): void => {
    if (!waited || window.scrollY < window.innerHeight / 2 || isBusy() || !mayAsk()) return
    stop()
    onReady()
  }
  window.addEventListener("scroll", check, { passive: true, signal: cancelled.signal })
  return stop
}
