import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"

/** A background, filling the nearest positioned box behind what's in it. */
export const CardPaper: React.FC<{ background: CardBackground }> = ({ background }) => {
  const { ink, tint, pattern, special } = CARD_BACKGROUND_LOOKS[background]
  if (!pattern && !special) return null
  return (
    <span
      aria-hidden="true"
      data-background={background}
      className={cn("pointer-events-none absolute inset-0", tint)}
    >
      {pattern ? <span className={cn("absolute inset-0", ink)} style={pattern} /> : null}
      {special?.frame ? (
        <span className={cn("absolute inset-2 border-3 border-double", special.frame)} />
      ) : null}
    </span>
  )
}

/** A special card's seal or postmark, drawn, for the picker's swatches. */
export const CardMark: React.FC<{ background: CardBackground; className?: string }> = ({
  background,
  className,
}) => {
  const special = CARD_BACKGROUND_LOOKS[background].special
  if (!special) return null
  return (
    <special.Mark className={cn("pointer-events-none absolute", special.markColor, className)} />
  )
}
