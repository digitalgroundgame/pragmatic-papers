import React from "react"

import { formatCount } from "@/utilities/formatCount"

/**
 * A count over the top right of an icon button's icon, on the button's own background so the
 * icon doesn't show through. The button is `relative`, and its `aria-label` includes the same number.
 */
export const CountBadge: React.FC<{ count: number }> = ({ count }) => (
  <span
    aria-hidden="true"
    data-slot="count-badge"
    className="bg-background text-foreground group-hover/button:bg-muted pointer-events-none absolute top-0.5 left-1/2 rounded-full px-0.5 text-[0.625rem] leading-3.5 font-semibold tabular-nums dark:group-hover/button:bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))]"
  >
    {formatCount(count)}
  </span>
)
