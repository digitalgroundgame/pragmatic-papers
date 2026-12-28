import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { DesignPaper } from "./CardLayers"
import { type CardDesign, paperOf } from "./cardLayers"
import { CardPaper } from "./CardPaper"

/** The card itself, before anything is written on it. A design covers the background. */
export const CardShell: React.FC<{
  label: string
  background?: CardBackground
  design?: CardDesign
  className?: string
  children: React.ReactNode
}> = ({ label, background = "plain", design, className, children }) => {
  const paper = design && paperOf(design)
  return (
    <section
      aria-label={label}
      className={cn(
        "border-t-brand bg-card text-card-foreground relative isolate overflow-hidden rounded-sm border border-t-8 shadow-lg",
        paper?.theme,
        paper?.corners,
        className,
      )}
      style={paper?.colors}
    >
      {design ? <DesignPaper design={design} /> : <CardPaper background={background} />}
      {children}
    </section>
  )
}
