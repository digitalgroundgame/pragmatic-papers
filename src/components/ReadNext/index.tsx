import React from "react"

/**
 * The end of an article: what to read next. Recommended is the main column and the panels its
 * aside, as `WithAside` lays them out, with the reel at the top of the aside. On a phone the
 * reel comes first, then Recommended, then the panels.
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
  if (reel == null && panels == null) {
    return <div className="container mt-12 max-w-3xl border-t pt-8">{recommended}</div>
  }
  return (
    <div className="container mt-12 max-w-6xl border-t pt-8">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_22rem]">
        {reel != null && <div className="lg:col-start-2 lg:row-start-1">{reel}</div>}
        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">{recommended}</div>
        {panels != null && (
          <aside
            aria-label="More to read"
            className="space-y-6 lg:col-start-2 lg:row-start-2 lg:self-start"
          >
            {panels}
          </aside>
        )}
      </div>
    </div>
  )
}
