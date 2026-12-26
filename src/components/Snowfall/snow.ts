import { useSyncExternalStore } from "react"

export const STOPPED_KEY = "pp:snow:stopped"

export type SnowState = "off-season" | "falling" | "stopped"

const listeners = new Set<() => void>()
/** This visit's choice, so the button still works where storage is blocked. */
let chosen: boolean | undefined

/** December, and New Year's Day. */
export function isSnowSeason(date: Date): boolean {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() === 1)
}

function isStopped(): boolean {
  if (chosen !== undefined) return chosen
  try {
    return localStorage.getItem(STOPPED_KEY) !== null
  } catch {
    return false
  }
}

export function setSnowStopped(stopped: boolean): void {
  chosen = stopped
  try {
    if (stopped) localStorage.setItem(STOPPED_KEY, "1")
    else localStorage.removeItem(STOPPED_KEY)
  } catch {
    // Storage blocked: `chosen` holds until the next page load.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Whether it's snowing, by the reader's own date. Pages are cached, so the server can't know
 * the day they're read on: it always answers "off-season".
 */
export function useSnow(today?: Date): SnowState {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!isSnowSeason(today ?? new Date())) return "off-season"
      return isStopped() ? "stopped" : "falling"
    },
    () => "off-season",
  )
}
