import type { CardPieces, PublishedPiece } from "@/components/Account/cardPieces"

const picture = (width: number, height: number, shapes: string): PublishedPiece["image"] => ({
  src: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes}</svg>`,
  ).replace(/[()']/g, (mark) => `%${mark.charCodeAt(0).toString(16)}`)}`,
  width,
  height,
})

const box = (width: number, height: number, fill: string) =>
  `<rect width="${width}" height="${height}" fill="${fill}"/>`

const paper = (
  name: string,
  color: string,
  settings: Partial<PublishedPiece> = {},
): PublishedPiece => ({
  name,
  kind: "paper",
  tone: "light",
  tileSize: 560,
  textColor: "#1c1f26",
  mutedColor: "#3b3f48",
  ...settings,
  image: picture(1120, 1120, box(1120, 1120, color)),
})

const dark = { tone: "dark", textColor: "#fbf1df", mutedColor: "#f8ecd8" } as const

const trim = (
  name: string,
  color: string,
  settings: Partial<PublishedPiece> = {},
): PublishedPiece => ({
  name,
  kind: "trim",
  ...settings,
  image: picture(
    240,
    240,
    `<rect x="24" y="24" width="192" height="192" fill="none" stroke="${color}" stroke-width="12"/>`,
  ),
})

const line = (name: string, hole: string): PublishedPiece => ({
  name,
  kind: "perforation",
  image: picture(
    288,
    28,
    [0, 72, 144, 216].map((x) => `<g transform="translate(${x} 0)">${hole}</g>`).join(""),
  ),
})

const mark = (
  name: string,
  finish: NonNullable<PublishedPiece["finish"]>,
  size: number,
  [width, height]: [number, number],
  color: string,
  settings: Partial<PublishedPiece> = {},
): PublishedPiece => {
  const round = finish !== "postage" && width === height
  return {
    name,
    kind: "mark",
    finish,
    size,
    ...settings,
    image: picture(
      width,
      height,
      round
        ? `<circle cx="${width / 2}" cy="${height / 2}" r="${width / 2}" fill="${color}"/>`
        : box(width, height, color),
    ),
  }
}

const seal = (name: string, color: string, settings?: Partial<PublishedPiece>) =>
  mark(name, "foil", 124, [280, 280], color, settings)
const wax = (name: string, color: string, tilt: number) =>
  mark(name, "wax", 112, [240, 240], color, { tilt })
const postage = (name: string, tilt: number) =>
  mark(`Stamp: ${name}`, "postage", 132, [232, 289], "#8fa9b8", { tilt })
const sticker = (name: string, tilt: number) =>
  mark(`Sticker: ${name}`, "stuck", 120, [256, 256], "#c9b06b", { tilt })
const ink = (
  name: string,
  shape: [number, number],
  size: number,
  tilt: number,
  color: NonNullable<PublishedPiece["ink"]>,
) => mark(`Ink: ${name}`, "ink", size, shape, "#000", { tilt, ink: color })

/**
 * Plain shapes with the settings of pieces that the private `card-art` repo publishes, to go with
 * `BASIC_PIECES` in tests, and in Storybook when staging's can't load (`stagingPieces.ts`). The real pictures don't belong in this repo.
 */
export const STAND_INS: CardPieces = {
  "cloth-paper": paper("Green cloth", "#234034", { ...dark, tileSize: 380 }),
  "blueprint-paper": paper("Blueprint", "#1f4468", { ...dark, tileSize: 400 }),
  "telegram-paper": paper("Telegram", "#dcc48c"),
  "marbled-paper": paper("Marbled paper", "#4a2530", dark),
  "tobacco-paper": paper("Tobacco leaf", "#4b3320", { ...dark, tileSize: null }),
  "loose-leaf-paper": paper("Loose leaf", "#f4f3ec", { punched: true }),
  "gold-trim": trim("Gold foil", "#d5b25f", {
    totalsColor: "#e6c67c",
    paleBrightness: 0.68,
    paleSaturation: 1.7,
  }),
  "silver-trim": trim("Silver foil", "#c5ccd2", { totalsColor: "#dfe5ea", paleBrightness: 0.62 }),
  "copper-trim": trim("Copper foil", "#c98a64", { totalsColor: "#e9b795", paleBrightness: 0.8 }),
  "leather-corners": {
    name: "Leather corners",
    kind: "corners",
    image: picture(
      512,
      512,
      `<path fill="#5d3a22" d="M0 0h128L0 128zM512 0v128L384 0zM0 512V384l128 128zM512 512H384l128-128z"/>`,
    ),
  },
  "perforation-fine": line("Fine holes", `<circle cx="36" cy="14" r="5"/>`),
  "perforation-wide": line(
    "Wide holes, as on postage",
    `<circle cx="18" cy="14" r="12"/><circle cx="54" cy="14" r="12"/>`,
  ),
  "perforation-slits": line(
    "Slits, as on a ticket",
    `<rect x="12" y="11" width="48" height="6" rx="3"/>`,
  ),
  "perforation-zigzag": line("Zigzag cuts", `<path d="M0 24L36 4L72 24L72 28L36 8L0 28z"/>`),
  "gold-seal": seal("Gold seal", "#d5b25f", { paleBrightness: 0.68, paleSaturation: 1.7 }),
  "silver-seal": seal("Silver seal", "#c5ccd2", { paleBrightness: 0.62 }),
  "embossed-seal": mark("Embossed seal", "embossed", 124, [280, 280], "#8888"),
  "wax-seal": wax("Green wax seal", "#2f5d43", 8),
  "wax-seal-orange": wax("Orange wax seal", "#c8502c", 6),
  "wax-seal-navy": wax("Navy wax seal", "#28395c", -10),
  "wax-seal-plum": wax("Plum wax seal", "#5a2f4d", 4),
  "wax-seal-honey": wax("Honey wax seal", "#b88a2e", -5),
  "stamp-elections": postage("Elections", 4),
  "stamp-courts": postage("The courts", -3),
  "stamp-floor-time": postage("Floor time", 3),
  "stamp-economy": postage("Economy", -4),
  "stamp-world": postage("World", 3),
  "stamp-science": postage("Science", -2),
  "stamp-first-edition": postage("First edition", -4),
  "stamp-newsletter": postage("Newsletter", 4),
  "stamp-sunday-reader": postage("Sunday reader", -3),
  "stamp-night-owl": postage("Night owl", 5),
  "sticker-whole-thing": sticker("Read the whole thing", -7),
  "sticker-coffee": sticker("Powered by coffee", 6),
  "label-bookplate": mark("Label: Bookplate", "stuck", 132, [232, 277], "#efe5cd", { tilt: -2 }),
  "ink-late-edition": ink("Late edition", [280, 280], 128, -4, "black"),
  "ink-hot-off-press": ink("Hot off press", [400, 163], 76, -6, "purple"),
  "ink-well-read": ink("Well read", [380, 211], 96, 5, "green"),
  "ink-first-comment": ink("First comment", [320, 245], 108, -5, "red"),
  "ink-telegram": ink("Telegram", [400, 242], 104, -3, "red"),
}
