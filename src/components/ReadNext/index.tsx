import React from "react"

import { cn } from "@/utilities/utils"

/** Desktop columns: the reel, Recommended, then the panels, each side column only when present. */
const COLUMNS = {
  both: "lg:grid-cols-[14rem_minmax(0,1fr)_18rem] xl:grid-cols-[16rem_minmax(0,1fr)_20rem]",
  reel: "lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]",
  panels: "lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]",
} as const

/**
 * The end of an article: what to read next. On desktop the reel, Recommended and the panels sit
 * side by side; on a phone they stack in that order.
 */
export function ReadNext({
  reel,
  recommended,
  panels,
}: {
  /** Null when Newsreel is off. */
  reel: React.ReactNode
  recommended: React.ReactNode
  /** Null when the template has no panels. */
  panels: React.ReactNode
}): React.ReactNode {
  const hasReel = reel != null
  const hasPanels = panels != null
  if (!hasReel && !hasPanels) {
    return <div className="container mt-12 max-w-3xl border-t pt-8">{recommended}</div>
  }
  const columns = hasReel && hasPanels ? "both" : hasReel ? "reel" : "panels"
  return (
    <div className="container mt-12 max-w-7xl border-t pt-8">
      <div className={cn("grid items-start gap-10", COLUMNS[columns])}>
        {hasReel && <div>{reel}</div>}
        <div className="min-w-0">{recommended}</div>
        {hasPanels && (
          <aside
            aria-label="More to read"
            className="space-y-6 [&>:first-child]:border-t-0 [&>:first-child]:pt-0"
          >
            {panels}
          </aside>
        )}
      </div>
    </div>
  )
}
