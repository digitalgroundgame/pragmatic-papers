import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { DesignPaper, WornEdge } from "./CardLayers"
import { type CardDesign, paperOf, trimOf } from "./cardLayers"
import { CardPaper } from "./CardPaper"

const grain = "url(/cards/ink-grain.webp)"
const soakedInk = {
  // Pale letters show every gap against dark paper, so a layer under the grain fills most of each.
  "--ink-grain": { "theme-light": grain, dark: `${grain}, linear-gradient(#0009, #0009)` },
  "--ink-spread": "0 0 0.7px currentColor",
}

export interface CardShellProps {
  background?: CardBackground
  /** Shown instead of the background. */
  design?: CardDesign
  minHeight?: number
}

/** The card itself, before anything is written on it. */
export const CardShell: React.FC<CardShellProps & { label: string; children: React.ReactNode }> = ({
  label,
  background = "plain",
  design,
  minHeight,
  children,
}) => {
  const paper = design && paperOf(design)
  return (
    <WornEdge design={design}>
      <section
        aria-label={label}
        className={cn(
          "bg-card text-card-foreground relative isolate flex flex-col overflow-hidden rounded-sm shadow-lg",
          // `DesignPaper` draws a design's stripe, so that it wears and lies under leather corners.
          !design && "border-t-brand border border-t-8",
          design && (trimOf(design)?.backing ? "p-2 pt-4" : "pt-2"),
          paper && [paper.theme, paper.corners],
        )}
        style={
          {
            minHeight,
            ...paper?.colors,
            ...(paper?.porous
              ? { ...soakedInk, "--ink-grain": soakedInk["--ink-grain"][paper.theme] }
              : null),
          } as React.CSSProperties
        }
      >
        {design ? <DesignPaper design={design} /> : <CardPaper background={background} />}
        {children}
      </section>
    </WornEdge>
  )
}
