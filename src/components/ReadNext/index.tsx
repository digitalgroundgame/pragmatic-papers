import React from "react"

/**
 * The end of an article: what to read next. On desktop the reel, Recommended and the panels sit
 * side by side; on a phone they stack in that order. A side column that renders nothing (Newsreel
 * with nothing to promote) takes no room: `empty:hidden`, in a flex row whose gaps only fall
 * between the columns shown.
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
  return (
    <div className="container mt-12 max-w-7xl border-t pt-8">
      <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
        {hasReel && <div className="empty:hidden lg:w-56 lg:shrink-0 xl:w-64">{reel}</div>}
        <div className="min-w-0 flex-1">{recommended}</div>
        {hasPanels && (
          <aside
            aria-label="More to read"
            className="space-y-6 empty:hidden lg:w-72 lg:shrink-0 xl:w-80 [&>:first-child]:border-t-0 [&>:first-child]:pt-0"
          >
            {panels}
          </aside>
        )}
      </div>
    </div>
  )
}
