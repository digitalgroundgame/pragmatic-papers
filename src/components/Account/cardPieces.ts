import type { CardPiece } from "@/payload-types"

/** What a card needs to know of a published piece. */
export const PIECE_SETTINGS = [
  "name",
  "kind",
  "tone",
  "tileSize",
  "textColor",
  "mutedColor",
  "porous",
  "punched",
  "finish",
  "ink",
  "size",
  "tilt",
  "totalsColor",
  "paleBrightness",
  "paleSaturation",
] as const satisfies readonly (keyof CardPiece)[]

export type PublishedPiece = Pick<CardPiece, (typeof PIECE_SETTINGS)[number]> & {
  image: { src: string; width: number; height: number }
}

/** Pieces from the Cards collection, by key. */
export type CardPieces = Partial<Record<string, PublishedPiece>>

export const pieceFor = (
  pieces: CardPieces | undefined,
  kind: PublishedPiece["kind"],
  key: string,
): PublishedPiece | undefined => {
  const piece = pieces?.[key]
  return piece?.kind === kind ? piece : undefined
}

/** An upload's name can hold what would end a `url()` early. */
const safeInCSS = (url: string) =>
  url.replace(/[ ()'"\\]/g, (mark) => `%${mark.charCodeAt(0).toString(16)}`)

export function toCardPieces(
  docs: Pick<CardPiece, (typeof PIECE_SETTINGS)[number] | "key" | "url" | "width" | "height">[],
): CardPieces {
  const pieces: CardPieces = {}
  for (const doc of docs) {
    const { url, width, height } = doc
    if (!url || !width || !height) continue
    // Only what's set, since the page carries these to the browser.
    const settings = Object.fromEntries(
      PIECE_SETTINGS.map((name) => [name, doc[name]]).filter(([, value]) => value != null),
    ) as Pick<CardPiece, (typeof PIECE_SETTINGS)[number]>
    pieces[doc.key] = { ...settings, image: { src: safeInCSS(url), width, height } }
  }
  return pieces
}
