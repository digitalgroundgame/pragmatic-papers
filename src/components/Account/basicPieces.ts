import type { PublishedPiece } from "./cardPieces"

const brown = { textColor: "#231b13", mutedColor: "#231b13" }

/**
 * The few pieces that come with the site, by key, so that a card can be drawn before any are
 * published. A published piece with the same key takes its place. All others are published to the
 * Cards collection from the private `card-art` repo: don't add their pictures here.
 */
export const BASIC_PIECES = {
  "cream-paper": {
    name: "Cream paper",
    kind: "paper",
    tone: "light",
    tileSize: 560,
    textColor: "#1f1c18",
    mutedColor: "#57524a",
    image: { src: "/cards/cream-paper.webp", width: 1120, height: 1120 },
  },
  "kraft-paper": {
    name: "Kraft paper",
    kind: "paper",
    tone: "light",
    tileSize: 560,
    ...brown,
    image: { src: "/cards/kraft-paper.webp", width: 1120, height: 1120 },
  },
  "library-paper": {
    name: "Library card",
    kind: "paper",
    tone: "light",
    tileSize: 560,
    ...brown,
    image: { src: "/cards/library-paper.webp", width: 1120, height: 1120 },
  },
  "perforation-pinholes": {
    name: "Pinholes",
    kind: "perforation",
    image: { src: "/cards/perforation-pinholes.webp", width: 288, height: 28 },
  },
  "label-barcode": {
    name: "Label: Barcode",
    kind: "mark",
    finish: "stuck",
    size: 80,
    tilt: 1.5,
    image: { src: "/cards/label-barcode.webp", width: 376, height: 156 },
  },
  postmark: {
    name: "Ink: Postmark",
    kind: "mark",
    finish: "ink",
    ink: "blue",
    size: 112,
    image: { src: "/cards/postmark.webp", width: 606, height: 279 },
  },
} satisfies Record<string, PublishedPiece>
