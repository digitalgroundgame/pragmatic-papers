import Image from "next/image"
import React from "react"

import { cn } from "@/utilities/utils"

import {
  CARD_CORNERS,
  ownPiece,
  CARD_INKS,
  CARD_WEAR,
  type CardDesign,
  type CardInkName,
  type CardPieceAge,
  type CardWearName,
  cornersPicture,
  markOf,
  markWidth,
  type MarkSpot,
  type PlacedMark,
  paperOf,
  perforationOf,
  perforationWear,
  type MarkRef,
  placeMarks,
  stripWear,
  trimOf,
  wearOf,
} from "./cardDesign"
import type { CardPieces } from "./cardPieces"
import { AgedPiece } from "./PieceWear"
import { CUT, linePictures, outlinePictures, wearPictures, wearStyle, WORN } from "./wearPictures"

/**
 * Cuts a worn card to the shape that's left. It cuts off a box shadow too, so shade a parent. A
 * corner torn off the right of the front is off the left of the back.
 */
export const WornEdge: React.FC<{
  design: CardDesign | undefined
  back?: boolean
  children: React.ReactNode
}> = ({ design, back, children }) => {
  const outline = design ? wearOf(design).outline : []
  if (!outline.length) return children
  return (
    <div className="h-full drop-shadow-lg">
      <div
        data-edge={outline.join(" ")}
        className={cn("h-full", CUT, back && "-scale-x-100")}
        style={wearStyle(outlinePictures(design!, outline))}
      >
        {back ? <div className="h-full -scale-x-100">{children}</div> : children}
      </div>
    </div>
  )
}

const HOLE = "url(/cards/loose-leaf-hole.webp)"

/**
 * Three holes and a margin line, on the other side when the sheet is turned over. The holes are
 * over the wear, since there's no paper in them to crease or stain.
 */
const PunchedEdge: React.FC<{ right?: boolean }> = ({ right }) => {
  const place = cn("absolute inset-y-0 w-9", right ? "right-0" : "left-0")
  return (
    <>
      <span
        data-punched={right ? "right" : "left"}
        className={cn(place, "border-[#d98a93]", right ? "border-l" : "border-r")}
      />
      <span
        data-holes
        className={cn(place, "z-6")}
        style={{
          backgroundImage: `${HOLE}, ${HOLE}, ${HOLE}`,
          backgroundPosition: "50% 12%, 50% 50%, 50% 88%",
          backgroundRepeat: "no-repeat",
          backgroundSize: "36px",
        }}
      />
    </>
  )
}

/** A design's paper, stripe and trim, behind what's in the nearest positioned box. */
export const DesignPaper: React.FC<{ design: CardDesign; back?: boolean }> = ({ design, back }) => {
  const paper = paperOf(design)
  const trim = trimOf(design)
  return (
    <span
      aria-hidden="true"
      data-paper={design.paper}
      className="pointer-events-none absolute inset-0"
      style={paper.surface}
    >
      {/* One lamp at the top left, where the pictures' light comes from. Only the paper needs it. */}
      <span
        data-light
        className={cn(
          "absolute inset-0 bg-[radial-gradient(110%_130%_at_10%_0%,var(--glow)_0%,#fff0_55%),linear-gradient(128deg,#0000_50%,#0006_118%)] mix-blend-soft-light",
          // Pale print is under the glow, so it's weaker there.
          paper.theme === "dark" ? "[--glow:#fff4]" : "[--glow:#fff9]",
        )}
      />
      {paper.punched ? <PunchedEdge right={back} /> : null}
      <span data-stripe className="bg-brand absolute inset-x-0 top-0 h-2" />
      {trim ? (
        <span
          data-trim={design.trim}
          className="absolute inset-x-0 top-2 bottom-0 border-40 border-transparent"
          style={{
            borderImage: `url(${trim.image}) 80 / 40px repeat`,
            filter: paper.theme === "theme-light" ? trim.onLight : undefined,
          }}
        />
      ) : null}
    </span>
  )
}

/**
 * What a card with corners lies in, 8px past it on every side. It stays put as the card turns over,
 * so it goes around both sides: a backing behind them, and the corners over them, wear and all.
 */
export const CardHolder: React.FC<{ design?: CardDesign; children: React.ReactNode }> = ({
  design,
  children,
}) => {
  const box = "pointer-events-none absolute -inset-2 border-64 border-transparent"
  const corners = design?.corners
  const picture = design && cornersPicture(design)
  const borderImage = `url(${picture}) 128 / 64px round`
  // Published corners have no backing of their own.
  const { backing } = (corners && ownPiece(CARD_CORNERS, corners)) || CARD_CORNERS.leather
  return (
    <div className="relative isolate perspective-[2400px]">
      {picture ? (
        <span
          aria-hidden="true"
          data-backing={corners}
          className={cn(box, "rounded-sm shadow-lg")}
          style={{
            borderImage,
            background: `url(${backing}) 0 0 / 128px border-box`,
          }}
        />
      ) : null}
      {children}
      {picture ? (
        <span
          aria-hidden="true"
          data-corners={corners}
          className={cn(
            box,
            // Only the corners and their shadow, since the card's edge swings past the rest.
            "z-1 [mask-image:linear-gradient(135deg,#000_46px,#0000_0),linear-gradient(225deg,#000_46px,#0000_0),linear-gradient(45deg,#000_46px,#0000_0),linear-gradient(315deg,#000_46px,#0000_0)] [mask-size:50%_50%] [mask-position:0_0,100%_0,0_100%,100%_100%] mask-no-repeat",
          )}
          style={{ borderImage }}
        />
      ) : null}
    </div>
  )
}

/**
 * A design's wear, over all that was on the card when it happened: the print, foil, ink,
 * and whatever is stuck on, which folds with the paper. Wax is too thick to.
 */
export const DesignWear: React.FC<{ design: CardDesign; back?: boolean }> = ({ design, back }) => {
  const { worn } = wearOf(design)
  const soaks = (name: CardWearName) => back && "soaks" in CARD_WEAR[name]
  // On the back, stains go under the plastic that's signed (4), and the rest goes over it.
  const layers = [
    { depth: "z-3", names: worn.filter(soaks) },
    { depth: "z-5", names: worn.filter((name) => !soaks(name)) },
  ]
  return layers.map(({ depth, names }) =>
    names.length ? (
      <span
        key={depth}
        aria-hidden="true"
        data-wear={names.join(" ")}
        className={cn("pointer-events-none absolute inset-0", depth, WORN, back && "-scale-x-100")}
        style={wearStyle(wearPictures(design, names))}
      />
    ) : null,
  )
}

/** Where each goes from 640px up. On a phone they're in a row of their own. */
const SPOTS: Record<MarkSpot, string> = {
  top: "sm:top-18 sm:right-(--mark-right)",
  below: "sm:top-54 sm:right-(--mark-right)",
  beside: "sm:max-md:hidden md:top-24 md:right-(--mark-right)",
}

/** For a seal on a card with a perforated line, which wouldn't be stuck or pressed over holes. */
const CLEAR_OF_LINE: Partial<Record<MarkSpot, string>> = {
  below: "sm:bottom-2 sm:right-(--mark-right)",
}

const COLUMNS = ["max-sm:col-start-1", "max-sm:col-start-2", "max-sm:col-start-3"]

/** Holds the marks and the boxes clicked to change them, each box in its mark's cell. */
export const MarksRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid grid-cols-3 items-center justify-items-start gap-2 sm:contents">
    {children}
  </div>
)

/** Where a mark goes, for the mark and for the box that's clicked to change it. */
export const markPlace = (
  { name, spot, column }: Pick<PlacedMark, "spot" | "column"> & { name?: MarkRef },
  { perforation, pieces }: Pick<CardDesign, "perforation" | "pieces">,
): string => {
  const seal = name && ["pressed", "wax"].includes(markOf(name, pieces).kind)
  return cn(
    "relative max-sm:row-start-1 sm:absolute",
    COLUMNS[column],
    // It's wider than its place, so it starts close to the stamp it cancels.
    name === "postmark" && column && "max-sm:-ml-10",
    (perforation && seal && CLEAR_OF_LINE[spot]) || SPOTS[spot],
  )
}

export const DesignMark: React.FC<{
  name: MarkRef
  onDark?: boolean
  className?: string
  right?: number
  ink?: CardInkName
  age?: CardPieceAge
  pieces?: CardPieces
}> = ({ name, onDark, className, right, ink, age = "used", pieces }) => {
  const { kind, image, size, tilt, onLight, embossed, ink: own } = markOf(name, pieces)
  const color = ink ?? own
  const place = cn(
    "pointer-events-none mb-0! h-[calc(var(--mark)/2)] w-auto max-w-none sm:h-(--mark)",
    className,
  )
  const style = {
    "--mark": `${size}px`,
    "--mark-right": right === undefined ? undefined : `${right}px`,
    rotate: tilt ? `${tilt}deg` : undefined,
  } as React.CSSProperties
  if (color)
    return (
      <span
        aria-hidden="true"
        data-mark={name}
        data-ink={color}
        className={cn("block [mask-size:100%_100%]", place)}
        style={{
          ...style,
          aspectRatio: `${image.width} / ${image.height}`,
          backgroundColor: CARD_INKS[color].color,
          maskImage: `url(${image.src})`,
        }}
      />
    )
  if (kind === "stuck")
    return (
      <span
        aria-hidden="true"
        data-mark={name}
        data-age={age}
        className={cn("relative block [--tall:calc(var(--mark)/2)] sm:[--tall:var(--mark)]", place)}
        style={{ ...style, aspectRatio: `${image.width} / ${image.height}` }}
      >
        <AgedPiece name={name} age={age} pieces={pieces} />
      </span>
    )
  return (
    <Image
      {...image}
      alt=""
      unoptimized
      data-mark={name}
      className={cn(embossed && onDark && "opacity-70 mix-blend-hard-light", place)}
      style={{ ...style, filter: onDark ? undefined : onLight }}
    />
  )
}

/** Every mark of a design, over the card's top part. */
export const DesignMarks: React.FC<{ design: CardDesign }> = ({ design }) => {
  return placeMarks(design.marks, design.pieces).map((mark) => {
    const { name, right, raised } = mark
    return (
      <DesignMark
        key={name}
        name={name}
        onDark={paperOf(design).theme === "dark"}
        ink={markOf(name, design.pieces).ink && design.inks?.[name]}
        age={design.ages?.[name]}
        right={right}
        pieces={design.pieces}
        className={cn(raised ? "z-10" : "z-1", markPlace(mark, design))}
      />
    )
  })
}

/** Room for a piece's tilt, on each side of it. */
const TILT = 8

/**
 * Where the piece stuck across the line is, from the card's right edge, on any card wider than a
 * phone. Both are 0 when nothing is. `SPOTS` puts it there.
 */
function pieceOverLine({ marks, pieces }: CardDesign): Record<"--from" | "--to", string> {
  const mark = placeMarks(marks, pieces).find(({ spot }) => spot === "below")
  if (!mark || markOf(mark.name, pieces).kind !== "stuck") return { "--from": "0px", "--to": "0px" }
  return {
    "--from": `${mark.right - TILT}px`,
    "--to": `${mark.right + markWidth(mark.name, pieces) + TILT}px`,
  }
}

/**
 * Between the card's two parts, on a design that has one: a line punched through paper, or one pressed into plastic. Paper
 * wears along its holes, and the holes stay open through any fold or stain.
 */
export const DesignDivider: React.FC<{ design: CardDesign }> = ({ design }) => {
  const { perforation } = design
  if (!perforation) return null
  if (!paperOf(design).porous)
    return (
      <span
        aria-hidden="true"
        data-divider="pressed"
        className="absolute inset-x-6 top-0 h-px bg-black/35 shadow-[0_1px_0_#ffffff33] md:inset-x-8"
      />
    )
  const worn = perforationWear(design)
  const line = (
    <>
      {worn.length ? (
        <span
          data-worn={worn.join(" ")}
          className={cn("absolute inset-0", WORN)}
          style={wearStyle(linePictures(design, worn, "perforation"))}
        />
      ) : null}
      <span
        data-perforation={perforation}
        className="absolute inset-0 bg-[length:144px_14px] bg-left bg-repeat-x"
        style={{ backgroundImage: `url(${perforationOf(design)})` }}
      />
    </>
  )
  const box = "pointer-events-none absolute -top-5 right-0 -left-(--card-margin,0px) h-10"
  const over = pieceOverLine(design)
  if (over["--to"] === "0px")
    return (
      <span aria-hidden="true" data-divider="punched" className={cn(box, "z-6")}>
        {line}
      </span>
    )
  // The holes are over the card's wear and its wear is over the piece, so no one depth puts them
  // under the piece. They're drawn in two parts: under it where
  // it is, and over the wear everywhere else.
  return (
    <>
      <span
        aria-hidden="true"
        data-divider="under"
        className={cn(
          box,
          "z-0 mask-[linear-gradient(to_left,#0000_var(--from),#000_0,#000_var(--to),#0000_0)] max-sm:hidden",
        )}
        style={over as React.CSSProperties}
      >
        {line}
      </span>
      <span
        aria-hidden="true"
        data-divider="punched"
        className={cn(
          box,
          "z-6 sm:mask-[linear-gradient(to_left,#000_var(--from),#0000_0,#0000_var(--to),#000_0)]",
        )}
        style={over as React.CSSProperties}
      >
        {line}
      </span>
    </>
  )
}

/**
 * The back's magnetic strip: tape, stuck over the paper and its wear, with dents and scratches of
 * its own.
 */
export const MagneticStrip: React.FC<{ design?: CardDesign; className?: string }> = ({
  design,
  className,
}) => {
  const worn = design ? stripWear(design) : []
  return (
    <div
      aria-hidden="true"
      data-strip={worn.join(" ")}
      className={cn(
        "relative z-6 bg-[linear-gradient(#2a2725,#171514_12%,#23201e_50%,#141211_88%,#2a2725)]",
        className,
      )}
    >
      {worn.length ? (
        <span
          className={cn("absolute inset-0 -scale-x-100", WORN)}
          style={wearStyle(linePictures(design!, worn, "strip"))}
        />
      ) : null}
    </div>
  )
}

/**
 * Large print on a design: the paper's grain shows through the ink, which spreads a hair past
 * the letters. `CardShell` sets the variables, so it does nothing on plastic or a plain card.
 * A mask cuts off a focus ring, so put these on the words, not on a button. It also cuts off a
 * g that hangs below a tight line, so large print needs it on a span, whose box is the font's.
 */
export const PRINTED =
  "[mask-image:var(--ink-grain,none)] [mask-position:var(--ink-at,0_0)] [mask-size:240px] [text-shadow:var(--ink-spread,none)]"

/** Above the wear, for what was added since, and the signature. */
export const OVER_WEAR = "relative z-6"

/** Small print: a finer grain and less spread. It was there first, so wear crosses it too. */
export const PRINTED_SMALL =
  "[mask-image:var(--ink-grain-small,none)] [mask-position:var(--ink-at,0_0)] [mask-size:240px] [text-shadow:var(--ink-spread-small,none)]"

/** The logo, which is a drawing, so a text shadow can't spread its ink. */
export const PRINTED_LOGO =
  "[filter:var(--ink-spread-drawn,none)] [mask-image:var(--ink-grain,none)] [mask-size:130px]"

/** On a list, so that its entries don't all wear in the same places. */
export const UNEVEN_INK =
  "[&>:nth-child(3n+2)]:[--ink-at:-67px_-41px] [&>:nth-child(3n)]:[--ink-at:-23px_-97px]"
