import type { CampaignAudience, CampaignSection } from "@/collections/Campaigns/options"
import { readAdminBarHint } from "@/components/AdminBar/hint"
import { isAnswered } from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"
import { hasSignedInCookie } from "@/plugins/sso/signedInCookie"

import { isPutAway } from "./memory"

const TICK_MS = 1_000

const SECTION = /^\/(articles|volumes|topics|contributors)(?:\/|$)/

/**
 * The part of the site a page is in, or null outside the ones people come to read: signing in,
 * the help docs or search, where a popup would be in the way.
 */
export const sectionOf = (pathname: string): CampaignSection | null =>
  pathname === "/" ? "home" : ((SECTION.exec(pathname)?.[1] as CampaignSection | undefined) ?? null)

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

// Staff who logged in with a password have no cookie the page can read, only the hint.
const isSignedIn = (): boolean => hasSignedInCookie() || readAdminBarHint()

/** Whether whoever is reading is someone a campaign is for. */
export const isFor = (audience: CampaignAudience): boolean =>
  audience === "everyone" || (audience === "signedIn") === isSignedIn()

/** Whether a campaign is for this reader, and they haven't answered it. */
export function mayAsk({ id, shows, audience, cooldownDays }: RunningCampaign): boolean {
  // The admin's live preview.
  if (window.self !== window.top) return false
  if (!isFor(audience)) return false
  // The footer's form and the account page subscribe people too.
  if (shows === "newsletter" && isAnswered(cooldownDays)) return false
  return !isPutAway(id, cooldownDays)
}

/** Whether the reader is in the middle of something: typing, or in a menu or another dialog. */
const isBusy = (): boolean =>
  document.activeElement?.matches("input, textarea, select, [contenteditable]") === true ||
  document.querySelector("[role=dialog], [role=menu], [role=listbox]") !== null

/**
 * Calls `onReady` once, with the first of `campaigns` that's for this reader, when they've had the
 * page in view for its delay or scrolled a screen, whichever comes first. If they're busy then, it
 * waits until they aren't. Returns what cancels it.
 */
export function whenReading(
  campaigns: RunningCampaign[],
  onReady: (campaign: RunningCampaign) => void,
): () => void {
  const soonest = Math.min(...campaigns.map(({ delaySeconds }) => delaySeconds))
  let viewed = 0
  // Unset for the first tick: a page can open already scrolled, from the back button or a link
  // to a heading, and that isn't the reader scrolling.
  let start: number | null = null
  const cancelled = new AbortController()
  const stop = (): void => cancelled.abort()

  const check = (): void => {
    const scrolled = start !== null && Math.abs(window.scrollY - start) >= window.innerHeight
    if (viewed < soonest * 1000 && !scrolled) return
    const campaign = campaigns.find(mayAsk)
    if (!campaign) return stop()
    if (viewed < campaign.delaySeconds * 1000 && !scrolled) return
    if (isBusy()) return
    stop()
    onReady(campaign)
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
