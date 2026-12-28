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
  wearOf,
} from "./cardLayers"

const wearPictures = (name: string) =>
  ({
    "--wear-wide": `url(/cards/wear-${name}-wide.webp)`,
    "--wear-tall": `url(/cards/wear-${name}-tall.webp)`,
  }) as React.CSSProperties

/** Cuts a worn card to the shape that's left. It cuts off a box shadow too, so shade a parent. */
export const WornEdge: React.FC<{ design: CardDesign | undefined; children: React.ReactNode }> = ({
  design,
  children,
}) => {
  const wear = design && wearOf(design)
  // The paper wears on its backing, but the leather around it doesn't.
  if (!wear || trimOf(design)?.backing) return children
  return (
    <div className="drop-shadow-lg">
      <div
        data-edge={wear}
        className="[mask-image:var(--wear-tall)] [mask-size:100%_100%] sm:[mask-image:var(--wear-wide)]"
        style={wearPictures(`${wear}-edge`)}
      >
        {children}
      </div>
    </div>
  )
}

const HOLE = "url(/cards/loose-leaf-hole.webp)"

/** Three holes and a margin line, on the other side when the sheet is turned over. */
const PunchedEdge: React.FC<{ right?: boolean; inset?: boolean }> = ({ right, inset }) => (
  <span
    data-punched={right ? "right" : "left"}
    className={cn(
      "absolute inset-y-0 w-9 border-[#d98a93]",
      right ? "border-l" : "border-r",
      right ? (inset ? "right-2" : "right-0") : inset ? "left-2" : "left-0",
    )}
    style={{
      backgroundImage: `${HOLE}, ${HOLE}, ${HOLE}`,
      backgroundPosition: "50% 12%, 50% 50%, 50% 88%",
      backgroundRepeat: "no-repeat",
      backgroundSize: "36px",
    }}
  />
)

/** A design's paper, stripe, trim and wear, behind what's in the nearest positioned box. */
export const DesignPaper: React.FC<{ design: CardDesign; back?: boolean }> = ({ design, back }) => {
  const paper = paperOf(design)
  const trim = trimOf(design)
  const wear = wearOf(design)
  const worn = wear ? (
    <span
      data-wear={wear}
      className={cn(
        "absolute bg-(image:--wear-tall) bg-[length:100%_100%] sm:bg-(image:--wear-wide)",
        trim?.backing ? "inset-2" : "inset-0",
      )}
      style={wearPictures(wear)}
    />
  ) : null
  return (
    <span
      aria-hidden="true"
      data-paper={design.paper}
      className="pointer-events-none absolute inset-0"
      style={paper.surface}
    >
      {paper.punched ? <PunchedEdge right={back} inset={trim?.backing} /> : null}
      <span
        data-stripe
        className={cn(
          "bg-brand absolute h-2",
          trim?.backing ? "inset-x-2 top-2" : "inset-x-0 top-0",
        )}
      />
      {trim?.backing ? worn : null}
      {trim ? (
        <span
          data-trim={design.trim}
          className={cn(
            "absolute inset-x-0 bottom-0 border-transparent",
            trim.backing ? "top-0 border-64" : "top-2 border-40",
            paper.theme === "theme-light" && trim.onLight,
          )}
          style={{
            borderImage: `url(${trim.image}) ${trim.backing ? "128 / 64px" : "80 / 40px"} round`,
          }}
        />
      ) : null}
      {trim?.backing ? null : worn}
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

/** Between the card's two parts: holes punched through paper, or a line pressed into plastic. */
export const DesignDivider: React.FC<{ design: CardDesign }> = ({ design }) =>
  paperOf(design).porous ? (
    <span
      aria-hidden="true"
      data-divider="punched"
      className="absolute -top-1.25 right-0 -left-(--card-margin,0px) h-2.5 bg-[length:144px_10px] bg-repeat-x"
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
