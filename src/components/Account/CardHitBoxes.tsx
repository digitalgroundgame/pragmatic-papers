"use client"

import React from "react"

import type { SavedDesign } from "@/collections/ReaderCards/design"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/utilities/utils"

import { drawable, markOf, type MarkSpot, markWidth, MOST_MARKS, placeMarks } from "./cardDesign"
import { SPOTS } from "./CardLayers"
import type { CardPart, CardParts } from "./cardParts"
import type { CardPieces } from "./cardPieces"

/** What a card being designed is clicked on, by the part of `ReaderCard` each is placed in. */
export interface HitBoxes {
  card: React.ReactNode
  marks: React.ReactNode
  line: React.ReactNode
}

/** Part of the card, which opens what it can be changed to. */
const HitBox: React.FC<{
  label: string
  title: string
  /** It covers the card, half of which stays in view beside the popup. */
  whole?: boolean
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}> = ({ label, title, whole, className, style, children }) => (
  <Popover>
    <PopoverTrigger
      aria-label={label}
      title={label}
      style={style}
      className={cn(
        "absolute cursor-pointer text-current ring-current outline-none ring-inset hover:ring-2 focus-visible:ring-3",
        // Nothing over what's being picked.
        "data-popup-open:bg-transparent data-popup-open:ring-2",
        className,
      )}
    />
    <PopoverContent
      aria-label={title}
      align="center"
      sideOffset={whole ? ({ anchor }) => -anchor.height / 2 : undefined}
      className="max-h-[min(24rem,var(--available-height))] w-96 max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto p-4"
    >
      {children}
    </PopoverContent>
  </Popover>
)

/** A clip path of rectangles, whose overlaps are holes. */
const cut = (...boxes: [left: string, top: string, right: string, bottom: string][]) =>
  `polygon(evenodd, ${boxes
    .map(([l, t, r, b]) => `0 0, ${l} ${t}, ${r} ${t}, ${r} ${b}, ${l} ${b}, ${l} ${t}, 0 0`)
    .join(", ")})`

const EDGE = cut(
  ["0px", "0px", "100%", "100%"],
  ["24px", "24px", "calc(100% - 24px)", "calc(100% - 24px)"],
)
const CORNER = "44px"
const FAR = `calc(100% - ${CORNER})`
const CORNERS = cut(
  ["0px", "0px", CORNER, CORNER],
  [FAR, "0px", "100%", CORNER],
  ["0px", FAR, CORNER, "100%"],
  [FAR, FAR, "100%", "100%"],
)

const DASHED = "rounded-sm border border-dashed border-current/70 bg-current/5"

/** The spot the next mark gets, in the order `placeMarks` fills them. */
const NEXT_SPOTS: MarkSpot[] = ["top", "below", "beside"]

export function cardHitBoxes(
  design: SavedDesign | null,
  pieces: CardPieces,
  { parts, markContent }: CardParts,
): HitBoxes {
  const box = (part: CardPart["part"], className: string, clipPath?: string) => {
    const found = parts.find((candidate) => candidate.part === part)
    return found ? (
      <HitBox
        label={`Change the ${found.title.toLowerCase()}`}
        title={found.title}
        whole={part !== "perforation"}
        className={className}
        style={{ clipPath }}
      >
        {found.content}
      </HitBox>
    ) : null
  }

  // By the names they're drawn under, in the order the reader has them.
  const names = design ? (drawable({ ...design, pieces }).marks ?? []) : []
  const placed = placeMarks(names, pieces)
  const marks = names.flatMap((name, index) => {
    const mark = placed.find((candidate) => candidate.name === name)
    if (!mark) return []
    const { label, image, size, tilt } = markOf(name, pieces)
    return [
      { index, label: `Change ${label}`, spot: mark.spot, right: mark.right, size, tilt, image },
    ]
  })
  const first = placed.find(({ spot }) => spot === "top")
  const next = NEXT_SPOTS.find((spot) => !placed.some((mark) => mark.spot === spot))
  if (next && names.length < MOST_MARKS) {
    marks.push({
      index: names.length,
      label: "Add a mark",
      spot: next,
      right: 32 + (next === "beside" && first ? markWidth(first.name, pieces) + 8 : 0),
      size: 112,
      tilt: undefined,
      image: { src: "", width: 1, height: 1 },
    })
  }

  return {
    card: (
      <>
        {box("paper", "inset-0 z-10")}
        {box("trim", "inset-0 z-11 bg-current/5", EDGE)}
        {box("corners", "inset-0 z-12 bg-current/10", CORNERS)}
      </>
    ),
    line: box("perforation", cn("inset-x-6 -top-4 z-11 h-8", DASHED)),
    marks: parts.some(({ part }) => part === "marks")
      ? marks.map(({ index, label, spot, right, size, tilt, image }) => (
          <HitBox
            // By place, so a popup stays open while its mark is swapped for others.
            key={index}
            label={label}
            title={label}
            className={cn(
              "z-13 mb-0! h-[calc(var(--mark)/2)] sm:h-(--mark)",
              "flex items-center justify-center text-2xl",
              DASHED,
              SPOTS[spot],
            )}
            style={
              {
                "--mark": `${size}px`,
                "--mark-right": `${right}px`,
                aspectRatio: `${image.width} / ${image.height}`,
                rotate: tilt ? `${tilt}deg` : undefined,
              } as React.CSSProperties
            }
          >
            {markContent(index)}
          </HitBox>
        ))
      : null,
  }
}
