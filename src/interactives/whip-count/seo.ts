import { formatLongDate } from "@/utilities/formatDate"

import { whipCountLayout, type CandidateCount } from "@/charts/whip-count/layout"
import { daysUntilVote } from "@/charts/whip-count/countdownLine"
import { withOutgoing, type WhipCountData } from "@/charts/whip-count/model"

/**
 * The count as the page opens on it: outgoing members aren't counted until a reader asks, so a
 * preview doesn't count them either.
 */
export const asOpened = (data: WhipCountData): WhipCountData => withOutgoing(data, false)

/** The first two candidates, the ones a link preview sets against each other, with their counts. */
export function headToHead(data: WhipCountData): CandidateCount[] {
  return whipCountLayout(asOpened(data))
    .sides.slice(0, 2)
    .map(({ candidate, backs, leans, forecast }) => ({ candidate, backs, leans, forecast }))
}

/**
 * The page's title for search results and link previews, with the count in it:
 * "Chuck Schumer 28, Chris Van Hollen 12: Who will lead Senate Democrats?".
 */
export function whipCountTitle(title: string, data: WhipCountData): string {
  const counts = headToHead(data)
  if (counts.length === 0) return title
  return `${counts.map((c) => `${c.candidate.name} ${c.backs}`).join(", ")}: ${title}`
}

/** A short, stable fingerprint of a string (FNV-1a), for a cache-busting query value. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * The preview image's path. Its query changes with the count and with the countdown's number
 * of days, so a platform that keeps images by URL fetches a new one exactly when the card's
 * text changes. A count with no vote time keeps one URL until its data changes.
 */
export function whipCountImagePath(slug: string, data: WhipCountData, now: Date): string {
  const days = daysUntilVote(data, now) ?? "none"
  return `/next/whip-counts/${encodeURIComponent(slug)}/image?v=${fingerprint(JSON.stringify(data))}-${days}`
}

/**
 * The card's eyebrow: when the count last changed, to the minute, in the zone its updates
 * are scheduled in (Eastern without a schedule), since the race moves within a day:
 * "WHIP COUNT · UPDATED NOV 14, 2:37 PM EST". Without a time, the count's own date.
 */
export function updatedLine(data: WhipCountData, updatedAt?: string): string {
  const at = updatedAt ? new Date(updatedAt) : null
  if (!at || Number.isNaN(at.getTime())) {
    return `WHIP COUNT · AS OF ${formatLongDate(`${data.asOf}T00:00:00Z`).toUpperCase()}`
  }
  const when = new Intl.DateTimeFormat("en-US", {
    timeZone: data.updates?.timeZone ?? "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  })
    .format(at)
    .replace(/\u202f/g, " ")
  return `WHIP COUNT · UPDATED ${when.toUpperCase()}`
}
