/** What the reader last answered: when they closed the popup, or that they're subscribed. */
export const POPUP_KEY = "pp-newsletter-popup"

const SUBSCRIBED = "subscribed"
const DAY_MS = 24 * 60 * 60 * 1000

function write(value: string): void {
  try {
    localStorage.setItem(POPUP_KEY, value)
  } catch {
    // Storage is blocked, which `isAnswered` reads as never ask.
  }
}

/** Never ask this browser again. */
export const rememberSubscribed = (): void => write(SUBSCRIBED)

/** Don't ask again until the cooldown is over. */
export const rememberDismissed = (now: number = Date.now()): void => write(String(now))

export function isSubscribed(): boolean {
  try {
    return localStorage.getItem(POPUP_KEY) === SUBSCRIBED
  } catch {
    return false
  }
}

/**
 * Whether to leave this reader alone. Without storage we could never remember that they closed
 * it, and would ask on every page, so then the answer is yes.
 */
export function isAnswered(cooldownDays: number, now: number = Date.now()): boolean {
  try {
    const answer = localStorage.getItem(POPUP_KEY)
    if (answer === null) return false
    if (answer === SUBSCRIBED) return true
    const dismissedAt = Number(answer)
    return Number.isFinite(dismissedAt) && now - dismissedAt < cooldownDays * DAY_MS
  } catch {
    return true
  }
}
