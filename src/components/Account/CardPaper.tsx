import Image from "next/image"
import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"

interface CardArtProps {
  background: CardBackground
  /** Shows a special card's rendered pictures, for the full-size card. */
  rendered?: boolean
}

/** A background, filling the nearest positioned box behind what's in it. */
export const CardPaper: React.FC<CardArtProps> = ({ background, rendered }) => {
  const { ink, tint, pattern, special } = CARD_BACKGROUND_LOOKS[background]
  if (!pattern && !special) return null
  const art = rendered ? special?.art : undefined
  return (
    <span
      aria-hidden="true"
      data-background={background}
      className={cn("pointer-events-none absolute inset-0", tint)}
      style={art && { backgroundImage: `url(${art.paper})`, backgroundSize: "380px" }}
    >
      {pattern ? <span className={cn("absolute inset-0", ink)} style={pattern} /> : null}
      {art?.frame ? (
        <span
          className="absolute inset-0 border-40 border-transparent"
          style={{ borderImage: `url(${art.frame}) 80 / 40px round` }}
        />
      ) : special?.frame ? (
        <span className={cn("absolute inset-2 border-3 border-double", special.frame)} />
      ) : null}
    </span>
  )
}

/** A special card's seal or postmark. */
export const CardMark: React.FC<CardArtProps & { className?: string }> = ({
  background,
  rendered,
  className,
}) => {
  const special = CARD_BACKGROUND_LOOKS[background].special
  if (!special) return null
  if (rendered) {
    return (
      <Image
        {...special.art.mark}
        alt=""
        unoptimized
        className={cn("pointer-events-none absolute", className)}
      />
    )
  }
  return (
    <special.Mark className={cn("pointer-events-none absolute", special.markColor, className)} />
  )
}
