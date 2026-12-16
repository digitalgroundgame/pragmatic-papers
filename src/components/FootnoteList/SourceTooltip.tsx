"use client"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** How long the pointer rests on a source chip before its full link shows. */
export const SOURCE_TOOLTIP_DELAY = 700

/**
 * Shows a source chip's full link after a long hover, or when the chip takes keyboard focus.
 * The chip itself stays server-rendered: the trigger is a span around it.
 */
export function SourceTooltip({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}): React.ReactNode {
  return (
    <Tooltip>
      <TooltipTrigger delay={SOURCE_TOOLTIP_DELAY} render={<span className="inline-flex" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-[min(32rem,90vw)] font-sans break-all">
        {href}
      </TooltipContent>
    </Tooltip>
  )
}
