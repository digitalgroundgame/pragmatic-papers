import Image from "next/image"
import React from "react"

import { cn } from "@/utilities/utils"

import { CARD_MARKS, type CardPieceAge, markOf, type MarkRef } from "./cardDesign"
import type { CardPieces } from "./cardPieces"

const CORNERS = {
  topLeft: { top: 0, left: 0 },
  topRight: { top: 0, right: 0 },
  bottomLeft: { bottom: 0, left: 0 },
  bottomRight: { bottom: 0, right: 0 },
}
/** The picture of bends has a column for each corner, and a row for each way to fold it. */
const COLUMNS = Object.keys(CORNERS)
const FOLDS = 5

const file = (name: string) => `url(/cards/piece-${name}.webp)`

/** A picture that repeats, showing another part of it on each piece. */
const tile = (name: string, place: number) => ({
  image: file(name),
  size: "calc(var(--tall) * 1.4)",
  // Not a percentage, which would only move it by how much it's larger than the piece.
  position: `calc(var(--tall) * ${((place * 53) % 140) / 100}) calc(var(--tall) * ${((place * 29) % 140) / 100})`,
})

const background = ({ image, size, position }: ReturnType<typeof tile>): React.CSSProperties => ({
  backgroundImage: image,
  backgroundSize: size,
  backgroundPosition: position,
})

/** One of two tears, larger than the piece, so that no two are torn along the same stretch. */
const tear = (place: number) => ({
  way: place % 2 ? "-back" : "",
  size: "150%",
  at: `${30 + ((place * 23) % 40)}% ${(place * 37) % 100}%`,
})

/**
 * As thin as the sticker is: a softer or longer shadow lifts it off the paper. It falls away from the
 * light only, and it's brown, since a grey ring all the way around looks like a glow.
 */
const SHADOW = "[filter:drop-shadow(0.6px_0.9px_0.5px_#2e1c0a80)]"

const Layer: React.FC<{ name: string; style: React.CSSProperties }> = ({ name, style }) => (
  <span data-piece-wear={name} className="absolute inset-0" style={style} />
)

const OWN_MARKS = Object.keys(CARD_MARKS)

/** Which part of the wear a piece shows, so that they don't all match. One the site doesn't know gets it from its key. */
export function wearPlace(name: string): number {
  const own = OWN_MARKS.indexOf(name)
  if (own >= 0) return own
  return [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7)
}

/** A sticker, postage stamp or label, and what has happened to it since it was stuck on. */
export const AgedPiece: React.FC<{
  name: MarkRef
  age: CardPieceAge
  pieces?: CardPieces
}> = ({ name, age, pieces }) => {
  const { image, bend, round } = markOf(name, pieces)
  const picture = <Image {...image} alt="" unoptimized className="mb-0! size-full max-w-none" />
  if (age === "new") return <span className={cn("absolute inset-0", SHADOW)}>{picture}</span>
  const place = wearPlace(name)
  // Nobody rips off a sticker that still looks new.
  const old = age !== "used"
  const shape = `url(${image.src})`
  const ripped = age === "ripped" ? tear(place) : undefined
  const inner = `calc(100% - var(--tall) * ${old ? 0.12 : 0.07})`
  const grime = tile("grime", place + 5)
  // Two pieces fold the same way only at different places.
  const reach = (round ? 54 : 34) * (1 + (Math.floor(place / FOLDS) % 3) * 0.2)
  return (
    <span
      // The tear cuts the shadow too: the paper left there is too thin to drop one. Without
      // no-clip, it would lose its shadow on every side, since that falls outside the box.
      className="absolute inset-0 mask-no-clip"
      style={
        ripped && {
          maskImage: file(`ripped-edge${ripped.way}`),
          maskSize: ripped.size,
          maskPosition: ripped.at,
        }
      }
    >
      <span className={cn("absolute inset-0", SHADOW)}>
        {/* The picture is cut along with its wear, or its own pale edge would show around the dirt. */}
        <span className="absolute inset-0 [mask-size:100%_100%]" style={{ maskImage: shape }}>
          {picture}
          <Layer
            name="flaked"
            style={{ ...background(tile("flaked", place)), opacity: old ? 1 : 0.55 }}
          />
          {/* The shape less a smaller one leaves its edge, whatever the piece looks like. */}
          <Layer
            name="rubbed"
            style={{
              ...background(tile("rubbed", place + 3)),
              maskImage: `${shape}, ${shape}`,
              maskSize: `100% 100%, ${inner} ${inner}`,
              maskPosition: "center",
              maskRepeat: "no-repeat",
              maskComposite: "exclude",
            }}
          />
          {old && place % 3 === 0 ? (
            <span
              data-piece-wear="crack"
              className="absolute inset-x-0 bg-size-[100%_100%]"
              style={{
                backgroundImage: file("crack"),
                top: `${36 + ((place * 7) % 20)}%`,
                height: "calc(var(--tall) * 0.12)",
              }}
            />
          ) : null}
          {bend ? (
            <span
              data-piece-wear="bend"
              className="absolute aspect-square"
              style={{
                ...CORNERS[bend],
                height: `${reach}%`,
                backgroundImage: file("bends"),
                backgroundSize: `${COLUMNS.length * 100}% ${FOLDS * 100}%`,
                backgroundPosition: `${(COLUMNS.indexOf(bend) / (COLUMNS.length - 1)) * 100}% ${((place % FOLDS) / (FOLDS - 1)) * 100}%`,
              }}
            />
          ) : null}
          {old ? (
            <span className="absolute inset-0 mix-blend-multiply">
              <Layer name="stains" style={background(tile("stains", place + 1))} />
              <Layer
                name="grime"
                style={{
                  boxShadow: "inset 0 0 calc(var(--tall) * 0.13) calc(var(--tall) * 0.01) #a5794a",
                  borderRadius: round ? "50%" : undefined,
                  maskImage: grime.image,
                  maskSize: grime.size,
                  maskPosition: grime.position,
                }}
              />
            </span>
          ) : null}
          {/* Over the dirt, since the paper under the print is clean. */}
          {ripped ? (
            <Layer
              name="ripped"
              style={{
                backgroundImage: file(`ripped${ripped.way}`),
                backgroundSize: ripped.size,
                backgroundPosition: ripped.at,
              }}
            />
          ) : null}
        </span>
      </span>
    </span>
  )
}
