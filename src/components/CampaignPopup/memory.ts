import { isRecord } from "@/utilities/isRecord"

/** What this reader did with each campaign's popup, and when they last closed any. */
export const CAMPAIGNS_KEY = "pp-campaigns-answers"

export const DAY_MS = 24 * 60 * 60 * 1000

interface Memory {
  /** When the reader last closed a popup, whichever it was. */
  last?: number
  /** By campaign id: when they closed it, or `done` once they did what it asked. */
  closed: Record<string, number | "done">
}

function read(): Memory {
  const stored = localStorage.getItem(CAMPAIGNS_KEY)
  if (stored === null) return { closed: {} }
  try {
    const value: unknown = JSON.parse(stored)
    if (!isRecord(value)) return { closed: {} }
    return {
      last: typeof value.last === "number" ? value.last : undefined,
      closed: isRecord(value.closed) ? (value.closed as Memory["closed"]) : {},
    }
  } catch {
    return { closed: {} }
  }
}

function remember(id: number, answer: number | "done", now?: number): void {
  try {
    const { last, closed } = read()
    const next: Memory = { last: now ?? last, closed: { ...closed, [id]: answer } }
    localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(next))
  } catch {
    // Storage is blocked, which `isPutAway` reads as never ask.
  }
}

export const rememberClosed = (id: number, now: number = Date.now()): void => remember(id, now, now)

export const rememberDone = (id: number, now: number = Date.now()): void =>
  remember(id, "done", now)

/** The reader had already done what it asks, so it never opened. Another may open right away. */
export const rememberMet = (id: number): void => remember(id, "done")

/** Whether the reader did what it asked. Closing its popup isn't an answer to its block. */
export function isDone(id: number): boolean {
  try {
    return read().closed[id] === "done"
  } catch {
    return false
  }
}

/**
 * Whether to keep a campaign's popup away: its reader did what it asked, closed it within its
 * cooldown, or closed any popup in the last day. Without storage it would ask on every page, so
 * then it never does.
 */
export function isPutAway(id: number, cooldownDays: number, now: number = Date.now()): boolean {
  try {
    const { last, closed } = read()
    if (last !== undefined && now - last < DAY_MS) return true
    const answer = closed[id]
    return answer === "done" || (answer !== undefined && now - answer < cooldownDays * DAY_MS)
  } catch {
    return true
  }
}
