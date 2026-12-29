import Image from "next/image"
import React from "react"

import { CARD_MARKS, type CardMarkName, type CardPieceAge, markOf } from "./cardDesign"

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
const tile = (name: string, x: number, y: number): React.CSSProperties => ({
  backgroundImage: file(name),
  backgroundSize: "calc(var(--tall) * 1.15)",
  // Not a percentage, which would only move it by how much it's larger than the piece.
  backgroundPosition: `calc(var(--tall) * ${(x % 100) / 87}) calc(var(--tall) * ${(y % 100) / 87})`,
})

/** One of two tears, larger than the piece, so that no two are torn along the same stretch. */
const tear = (place: number) => ({
  way: place % 2 ? "-back" : "",
  size: "150%",
  at: `${30 + ((place * 23) % 40)}% ${(place * 37) % 100}%`,
})

/** As thin as the sticker is: a softer or longer shadow lifts it off the paper. */
const SHADOW =
  "[filter:drop-shadow(0_0_0.5px_#0006)_drop-shadow(0.6px_0.8px_0.4px_#0006)] mb-0! size-full max-w-none"

const Layer: React.FC<{ name: string; style: React.CSSProperties }> = ({ name, style }) => (
  <span data-piece-wear={name} className="absolute inset-0" style={style} />
)

/** A sticker, postage stamp or label, and what has happened to it since it was stuck on. */
export const AgedPiece: React.FC<{ name: CardMarkName; age: CardPieceAge }> = ({ name, age }) => {
  const { image, bends, round } = markOf(name)
  const picture = <Image {...image} alt="" unoptimized className={SHADOW} />
  if (age === "new") return picture
  const place = Object.keys(CARD_MARKS).indexOf(name)
  // Nobody rips off a sticker that still looks new.
  const old = age !== "used"
  const shape = `url(${image.src})`
  const ripped = age === "ripped" ? tear(place) : undefined
  // Two pieces fold the same way only at different places.
  const reach = 1 + (Math.floor(place / FOLDS) % 3) * 0.2
  const bent = [
    { corner: bends?.[0], size: (round ? 54 : 34) * reach, fold: place % FOLDS },
    {
      corner: old ? bends?.[1] : undefined,
      size: (round ? 44 : 26) * reach,
      fold: (place + 2) % FOLDS,
    },
  ]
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
      {picture}
      {/* Cut to the piece's own shape. */}
      <span className="absolute inset-0 [mask-size:100%_100%]" style={{ maskImage: shape }}>
        <Layer name="scratches" style={tile("scratches", place * 53, place * 29)} />
        {old ? (
          <Layer name="scratches" style={tile("scratches", place * 17 + 45, place * 71)} />
        ) : null}
        {/* The shape less a smaller one leaves its edge, whatever the piece looks like. */}
        <Layer
          name="rubbed"
          style={{
            ...tile("rubbed", place * 37, place * 61),
            maskImage: `${shape}, ${shape}`,
            maskSize: `100% 100%, calc(100% - var(--tall) * ${old ? 0.14 : 0.06}) calc(100% - var(--tall) * ${old ? 0.14 : 0.06})`,
            maskPosition: "center",
            maskRepeat: "no-repeat",
            maskComposite: "exclude",
          }}
        />
        {bent.map(({ corner, size, fold }) =>
          corner ? (
            <span
              key={corner}
              data-piece-wear="bend"
              className="absolute aspect-square"
              style={{
                ...CORNERS[corner],
                height: `${size}%`,
                backgroundImage: file("bends"),
                backgroundSize: `${COLUMNS.length * 100}% ${FOLDS * 100}%`,
                backgroundPosition: `${(COLUMNS.indexOf(corner) / (COLUMNS.length - 1)) * 100}% ${(fold / (FOLDS - 1)) * 100}%`,
              }}
            />
          ) : null,
        )}
        {old ? <Layer name="yellowed" style={{ backgroundColor: "#7854281e" }} /> : null}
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
  )
}
