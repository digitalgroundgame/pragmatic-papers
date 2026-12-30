import React from "react"

import type { CardBackground } from "@/collections/Users/cardBackground"
import { cn } from "@/utilities/utils"

import { DesignPaper, DesignWear, WornEdge } from "./CardLayers"
import { type CardDesign, paperOf } from "./cardDesign"
import { CardPaper } from "./CardPaper"

const grain = "url(/cards/ink-grain.webp)"
const soakedInk = {
  // Pale letters show every gap against dark paper, so a layer under the grain fills most of each.
  "--ink-grain": { "theme-light": grain, dark: `${grain}, linear-gradient(#0009, #0009)` },
  "--ink-grain-small": "url(/cards/ink-grain-small.webp)",
  "--ink-spread": "0 0 0.7px currentColor",
  "--ink-spread-small": "0 0 0.4px currentColor",
  "--ink-spread-drawn": "drop-shadow(0 0 0.3px currentColor)",
}

export interface CardShellProps {
  background?: CardBackground
  /** Shown instead of the background. */
  design?: CardDesign
  /** The card's other side, as tall as the box it's in. */
  back?: boolean
  /** The button that turns the card over. It's in one place on both sides, so it can be pressed again. */
  turn?: React.ReactNode
  /** What lies over all that's on it but that button. */
  over?: React.ReactNode
}

/** The card itself, before anything is written on it. */
export const CardShell: React.FC<CardShellProps & { label: string; children: React.ReactNode }> = ({
  label,
  background = "plain",
  design,
  back,
  turn,
  over,
  children,
}) => {
  const paper = design && paperOf(design)
  const corners = design?.corners
  return (
    <WornEdge design={design} back={back}>
      <section
        aria-label={label}
        className={cn(
          "bg-card text-card-foreground relative isolate flex flex-col overflow-hidden rounded-sm shadow-lg",
          // `DesignPaper` draws a design's stripe, so that it wears and lies under leather corners.
          back && (corners ? "h-[calc(100%+1rem)]" : "h-full"),
          !design && "border-t-brand border border-t-8",
          // Leather reaches past the card on every side, and the card stays the size and place it was.
          design && (corners ? "-m-2 p-2 pt-4" : "pt-2"),
          paper?.punched && [
            // Less padding on wide cards, so the margin doesn't narrow the lines and wrap them.
            "[--card-margin:16px] md:[--card-margin:20px] md:[--card-padding:22px]",
            back
              ? "pr-(--card-margin)"
              : corners
                ? "pl-[calc(var(--card-margin)+0.5rem)]"
                : "pl-(--card-margin)",
          ],
          paper && [paper.theme, paper.rounded],
        )}
        style={
          {
            ...paper?.colors,
            ...(paper?.porous
              ? { ...soakedInk, "--ink-grain": soakedInk["--ink-grain"][paper.theme] }
              : null),
          } as React.CSSProperties
        }
      >
        {design ? (
          <DesignPaper design={design} back={back} />
        ) : (
          <CardPaper background={background} />
        )}
        {children}
        {over}
        {turn ? (
          <div
            data-turn
            className={cn(
              "absolute",
              over && "z-20",
              // The same place on the card either way: leather makes its box larger on every side.
              corners ? "right-5 bottom-5 md:right-7" : "right-3 bottom-3 md:right-5",
            )}
          >
            {turn}
          </div>
        ) : null}
        {design ? <DesignWear design={design} back={back} /> : null}
      </section>
    </WornEdge>
  )
}
