"use client"

import React from "react"

import type { SavedDesign } from "@/collections/ReaderCards/design"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/utilities/utils"

import { drawable, markOf, type MarkSpot, markWidth, MOST_MARKS, placeMarks } from "./cardDesign"
import { markPlace } from "./CardLayers"
import type { CardPart, CardParts } from "./cardParts"
import type { CardPieces } from "./cardPieces"

/** What a card being designed is clicked on, by the part of `ReaderCard` each is placed in. */
export interface HitBoxes {
  card: React.ReactNode
  marks: React.ReactNode
  line: React.ReactNode
  photo: React.ReactNode
  /** Shows the paper can be clicked. The click itself goes through to `card`. */
  name: React.ReactNode
  /** One for each total, in order. */
  stats: React.ReactNode[]
  pins: React.ReactNode
  /** Only for someone with more than one. */
  role?: React.ReactNode
}

export const HIT = cn(
  "group absolute cursor-pointer text-current ring-current outline-none ring-inset hover:ring-2 focus-visible:ring-3",
  // Nothing over what's being picked.
  "data-popup-open:bg-transparent data-popup-open:ring-2",
)

/** Part of the card, which opens what it can be changed to. */
const HitBox: React.FC<{
  label: string
  title: string
  /** It covers the card, half of which stays in view beside the popup. */
  whole?: boolean
  className?: string
  style?: React.CSSProperties
  /** Drawn in the box itself. */
  outline?: React.ReactNode
  children: React.ReactNode
}> = ({ label, title, whole, className, style, outline, children }) => (
  <Popover>
    <PopoverTrigger aria-label={label} title={label} style={style} className={cn(HIT, className)}>
      {outline}
    </PopoverTrigger>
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

export const DASHED = "rounded-sm border border-dashed border-current/70 bg-current/5"

/** All but the middle of the card, and the box that shows it can be clicked, along the top between the corners. */
const EDGE =
  "polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 24px 24px, 48px 24px, 48px 26px, calc(100% - 48px) 26px, calc(100% - 48px) 24px, calc(100% - 24px) 24px, calc(100% - 24px) calc(100% - 24px), 24px calc(100% - 24px), 24px 24px)"

/** All but the bottom right, where `CardShell` puts the turn button: the whole end of a single row. */
const TURN_TOP = "clamp(0px, (100% - 60px) * 999, 100% - var(--turn-h))"
const BESIDE_TURN = `polygon(0 0, 100% 0, 100% ${TURN_TOP}, calc(100% - var(--turn-w)) ${TURN_TOP}, calc(100% - var(--turn-w)) 100%, 0 100%)`

/** Between a mark and the end of the line's box, with room for the mark's tilt. */
const GAP = 8

/** The spot the next mark gets, in the order `placeMarks` fills them. */
const NEXT_SPOTS: MarkSpot[] = ["top", "below", "beside"]

export function cardHitBoxes(
  design: SavedDesign | null,
  pieces: CardPieces,
  { parts, markContent, details }: CardParts,
): HitBoxes {
  const box = (
    part: CardPart["part"],
    className: string,
    more?: { style: React.CSSProperties; outline?: React.ReactNode },
  ) => {
    const found = parts.find((candidate) => candidate.part === part)
    return found ? (
      <HitBox
        label={`Change the ${found.title.toLowerCase()}`}
        title={found.title}
        whole={part === "paper" || part === "trim"}
        className={className}
        {...more}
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
    const { spot, right, column } = mark
    return [
      {
        index,
        name,
        label: `Change ${label}`,
        spot,
        right,
        column,
        width: markWidth(name, pieces),
        size,
        tilt,
        image,
      },
    ]
  })
  const first = placed.find(({ spot }) => spot === "top")
  const next = NEXT_SPOTS.find((spot) => !placed.some((mark) => mark.spot === spot))
  if (next && names.length < MOST_MARKS) {
    marks.push({
      index: names.length,
      name: "",
      label: "Add a mark",
      spot: next,
      right: 32 + (next === "beside" && first ? markWidth(first.name, pieces) + 8 : 0),
      column: names.length,
      width: 112,
      size: 112,
      tilt: undefined,
      image: { src: "", width: 1, height: 1 },
    })
  }

  // The line's box ends where the mark across it begins, which a phone has none of.
  const across = marks.find(({ spot }) => spot === "below")
  const lineEnds = {
    "--line-end": `${across ? across.right + across.width + GAP : 24}px`,
  } as React.CSSProperties

  // The name's box stops at the marks beside it, which a long name can run under.
  const ends = (...spots: MarkSpot[]) =>
    Math.max(
      0,
      ...marks.filter(({ spot }) => spots.includes(spot)).map(({ right, width }) => right + width),
    )
  const nameEnds = {
    "--name-end": `${ends("top")}px`,
    "--name-end-wide": `${ends("top", "beside")}px`,
  } as React.CSSProperties

  return {
    card: (
      <>
        {box("paper", "inset-0 z-10")}
        {box("trim", "inset-0 z-11 bg-current/5", {
          style: { clipPath: EDGE },
          outline: <span className={cn("absolute inset-x-12 top-0.5 h-6", DASHED)} />,
        })}
        {/* They're changed together, so one stands for all four. */}
        {box("corners", cn("top-0.5 left-0.5 z-12 size-11", DASHED))}
      </>
    ),
    photo: (
      <HitBox
        label="Change the photo"
        title="Photo"
        className={cn("-inset-1 z-13 -rotate-2", DASHED)}
      >
        {details.photo}
      </HitBox>
    ),
    name: parts.some(({ part }) => part === "paper") ? (
      <span
        aria-hidden="true"
        style={nameEnds}
        className={cn(
          "pointer-events-none absolute -inset-x-2 -inset-y-1 z-11",
          "sm:max-w-[calc(100cqw+var(--name-room)+20px-var(--name-end))]",
          "md:max-w-[calc(100cqw+var(--name-room-wide)+20px-var(--name-end-wide))]",
          DASHED,
        )}
      >
        <span className="absolute bottom-full left-0 text-xs leading-5">Paper</span>
      </span>
    ) : null,
    // Under the marks, which can lie over the last of them.
    stats: details.stats.map(({ label, content }, index) => (
      <HitBox
        key={index}
        label={label}
        title={label}
        className={cn("-inset-x-0.5 -inset-y-1 z-12 sm:-inset-x-1.5", DASHED)}
      >
        {content}
      </HitBox>
    )),
    pins: details.pins ? (
      <HitBox
        label="Change the pins"
        title="Pins"
        className={cn(
          "-inset-1 z-12 [--turn-h:42px] [--turn-w:26px] sm:[--turn-h:34px] sm:[--turn-w:72px]",
          DASHED,
        )}
        style={{ clipPath: BESIDE_TURN }}
        outline={
          // The sides the turn button's corner cuts off, just inside the cut.
          <span
            className="absolute -right-px -bottom-px w-[calc(var(--turn-w)+1px)] border-t border-l border-dashed border-current/70 group-hover:border-2 group-hover:border-solid group-hover:border-current"
            style={{ top: `calc(${TURN_TOP} - 1px)` }}
          />
        }
      >
        {details.pins}
      </HitBox>
    ) : null,
    line: box(
      "perforation",
      cn("inset-x-6 -top-2.5 z-11 h-4.5 sm:-top-4 sm:right-(--line-end) sm:h-8", DASHED),
      { style: lineEnds },
    ),
    marks: parts.some(({ part }) => part === "marks")
      ? marks.map(({ index, name, label, spot, right, column, size, tilt, image }) => (
          <HitBox
            // By place, so a popup stays open while its mark is swapped for others.
            key={index}
            label={label}
            title={label}
            className={cn(
              "z-13 mb-0! h-[calc(var(--mark)/2)] sm:h-(--mark)",
              "flex items-center justify-center text-2xl",
              DASHED,
              markPlace({ name, spot, column }, { perforation: design?.perforation, pieces }),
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
