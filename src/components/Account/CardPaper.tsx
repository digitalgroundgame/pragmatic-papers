import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"

/** A background, filling the nearest positioned box behind what's in it. */
export const CardPaper: React.FC<{ background: CardBackground }> = ({ background }) => {
  const { ink, tint, pattern } = CARD_BACKGROUND_LOOKS[background]
  if (!pattern) return null
  return (
    <span
      aria-hidden="true"
      data-background={background}
      className={cn("pointer-events-none absolute inset-0", tint)}
    >
      <span className={cn("absolute inset-0", ink)} style={pattern} />
    </span>
  )
}
