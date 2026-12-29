import type { CardPiece } from "@/payload-types"

/** The settings of a published piece that change how a card is drawn. */
export const PIECE_SETTINGS = [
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

/**
 * Pieces from the Cards collection, by key. One that's in it takes the place of the site's own copy
 * in `public/cards`, whose key is its file's name.
 */
export type CardPieces = Partial<Record<string, PublishedPiece>>

export const pieceFor = (
  pieces: CardPieces | undefined,
  kind: PublishedPiece["kind"],
  key: string,
): PublishedPiece | undefined => {
  const piece = pieces?.[key]
  return piece?.kind === kind ? piece : undefined
}

/** `/cards/gold-seal.webp` is the site's copy of `gold-seal`. */
export const keyOfPicture = (src: string): string => src.replace(/^.*\/|\.webp$/g, "")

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
