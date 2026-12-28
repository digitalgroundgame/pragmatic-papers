import Image from "next/image"
import React from "react"

import { cn } from "@/utilities/utils"

import {
  type CardDesign,
  type CardMarkName,
  markOf,
  type MarkSpot,
  paperOf,
  placeMarks,
  trimOf,
} from "./cardLayers"

/** A design's paper and trim, filling the nearest positioned box behind what's in it. */
export const DesignPaper: React.FC<{ design: CardDesign }> = ({ design }) => {
  const paper = paperOf(design)
  const trim = trimOf(design)
  return (
    <span
      aria-hidden="true"
      data-paper={design.paper}
      className="pointer-events-none absolute inset-0"
      style={paper.surface}
    >
      {trim ? (
        <span
          data-trim={design.trim}
          className={cn(
            "absolute inset-0 border-40 border-transparent",
            paper.theme === "theme-light" && trim.onLight,
          )}
          style={{ borderImage: `url(${trim.image}) 80 / 40px round` }}
        />
      ) : null}
    </span>
  )
}

const SPOTS: Record<MarkSpot, string> = {
  // On a phone it sits over the line above the achievements, clear of the name.
  top: "right-6 -bottom-12 sm:top-18 sm:right-8 sm:bottom-auto",
  below: "top-54 right-8 max-sm:hidden",
  beside: "top-24 right-36 max-md:hidden",
}

export const DesignMark: React.FC<{
  name: CardMarkName
  onDark?: boolean
  className?: string
}> = ({ name, onDark, className }) => {
  const { kind, image, size, tilt, onLight } = markOf(name)
  return (
    <Image
      {...image}
      alt=""
      unoptimized
      className={cn(
        "pointer-events-none mb-0! h-[calc(var(--mark)/2)] w-auto max-w-none sm:h-(--mark)",
        kind === "ink" && (onDark ? "opacity-85 brightness-0 invert" : "mix-blend-multiply"),
        kind === "stuck" && "drop-shadow-md",
        !onDark && onLight,
        name === "embossedSeal" && onDark && "mix-blend-hard-light",
        className,
      )}
      style={
        { "--mark": `${size}px`, rotate: tilt ? `${tilt}deg` : undefined } as React.CSSProperties
      }
    />
  )
}

/** Every mark of a design, over the card's top part. */
export const DesignMarks: React.FC<{ design: CardDesign }> = ({ design }) =>
  placeMarks(design.marks).map(({ name, spot }) => (
    <DesignMark
      key={name}
      name={name}
      onDark={paperOf(design).theme === "dark"}
      className={cn(
        "absolute z-10",
        SPOTS[spot],
        // Its waves run over the stamp's edge.
        spot === "beside" && name === "postmark" && "right-20",
      )}
    />
  ))

/** What a postcard has printed on it: its title, and a box for the stamp while there's none. */
export const PostcardPrint: React.FC<{ stamped: boolean }> = ({ stamped }) => (
  <span aria-hidden="true" className="text-[#6b5334] max-sm:hidden">
    <span className="absolute top-7 left-1/2 -translate-x-1/2 font-serif text-lg font-bold tracking-[0.35em] uppercase">
      Post card
    </span>
    {stamped ? null : (
      <span className="absolute top-18 right-8 flex h-32 w-26 items-center justify-center border border-dashed border-current p-2 text-center font-serif text-xs font-bold tracking-widest uppercase">
        Place stamp here
      </span>
    )}
  </span>
)
