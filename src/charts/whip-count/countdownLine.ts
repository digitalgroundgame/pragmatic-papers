import { DAY_MS } from "@/utilities/time"

import type { WhipCountData } from "./model"

/**
 * Whole days left until the vote, counting a part day as one: 1 in its last 24 hours, 0 once
 * it has started. Null with no vote time.
 */
export function daysUntilVote(data: WhipCountData, now: Date): number | null {
  if (!data.voteAt) return null
  const left = Date.parse(data.voteAt) - now.getTime()
  if (Number.isNaN(left)) return null
  return left <= 0 ? 0 : Math.ceil(left / DAY_MS)
}

/**
 * The countdown as a line: "17 days to the vote", "1 day to the vote". Null with no vote time
 * and once the vote has started, as the page's clock stops drawing then.
 */
export function countdownLine(data: WhipCountData, now: Date): string | null {
  const days = daysUntilVote(data, now)
  if (!days) return null
  return `${days} ${days === 1 ? "day" : "days"} to the vote`
}
