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
            "absolute inset-x-0 top-2.5 bottom-0 border-40 border-transparent",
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

/** The orange strip along the top: glossy plastic, thick enough to catch light and drop a shadow. */
export const DesignStrip: React.FC = () => (
  <span
    aria-hidden="true"
    data-strip
    className="bg-brand relative z-10 block h-2.5 bg-[linear-gradient(100deg,#fff0_8%,#ffffff52_15%,#ffffff1f_19%,#fff0_19.5%,#fff0_61%,#ffffff40_70%,#fff0_78%),linear-gradient(#ffffff80_0,#ffffff26_22%,#fff0_45%,#0000_62%,#00000038)] shadow-[0_1px_1px_#00000073,0_2px_5px_#0000004d]"
  />
)

/** Between the card's two parts: holes punched through paper, or a line pressed into plastic. */
export const DesignDivider: React.FC<{ design: CardDesign }> = ({ design }) =>
  paperOf(design).porous ? (
    <span
      aria-hidden="true"
      data-divider="punched"
      className="absolute inset-x-0 -top-1.25 h-2.5 bg-[length:144px_10px] bg-repeat-x"
      style={{ backgroundImage: "url(/cards/perforation.webp)" }}
    />
  ) : (
    <span
      aria-hidden="true"
      data-divider="pressed"
      className="absolute inset-x-6 top-0 h-px bg-black/35 shadow-[0_1px_0_#ffffff33] md:inset-x-8"
    />
  )

/**
 * Large print on a design: the paper's grain shows through the ink, which spreads a hair past
 * the letters. `CardShell` sets the variables, so it does nothing on plastic or a plain card.
 */
export const PRINTED =
  "[mask-image:var(--ink-grain,none)] [mask-size:240px] [text-shadow:var(--ink-spread,none)]"
