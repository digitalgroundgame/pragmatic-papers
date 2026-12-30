import type { Webhook } from "@/payload-types"

const PUSHED_AT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium" })

/** "Vol. 56 - Dec 16, 2026, 3:14:00 PM" for the webhook's latest push, or "-" when it has none. */
export function mostRecentPush(pushed: Webhook["pushed"]): string {
  // `reduce` with no seed throws on an empty array, which a webhook that has never
  // pushed (or had its history cleared) stores, failing every read of it.
  const latest = pushed
    ?.map((v) => ({ vol: v.volumeNumber, time: new Date(v.timePushed ?? 0) }))
    .reduce<{ vol?: number | null; time: Date } | undefined>(
      (prev, curr) => (prev && prev.time > curr.time ? prev : curr),
      undefined,
    )
  if (!latest) return "-"
  const vol = latest.vol != null ? `Vol. ${latest.vol}` : "Special edition"
  return `${vol} - ${PUSHED_AT.format(latest.time)}`
}
