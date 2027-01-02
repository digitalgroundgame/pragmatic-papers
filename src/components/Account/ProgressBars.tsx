import React from "react"

import { cn } from "@/utilities/utils"

/** One bar per step, the done ones filled. The words beside it say the same. */
export const ProgressBars: React.FC<{ done: number; total: number }> = ({ done, total }) => (
  <div aria-hidden className="flex gap-1">
    {Array.from({ length: total }, (_, i) => (
      <span
        key={i}
        className={cn("h-2 flex-1 rounded-xs", i < done ? "bg-foreground" : "bg-foreground/15")}
      />
    ))}
  </div>
)
