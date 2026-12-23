import type { InteractiveMapBlock } from "@/payload-types"
import { escapeHTML } from "@/utilities/feedHTML"
import {
  logoBox,
  type PicturePalette,
  round,
  SERIF,
  serif,
  viewBoxSize,
  wrap,
} from "@/charts/picture/svg"

import { getDivergingRedBlueLegend, staticColor, type ColorScaleType } from "./colorScale"
import type { ResolvedMap } from "./types"

// The drawing's own units. Substack's column is about 680px wide, and the image is drawn
// at twice that for dense screens.
const WIDTH = 680
const PIXEL_DENSITY = 2
const PADDING = 16
const GAP = 12
// The site's sans, which the legend uses on the page and the deployed image installs
// (dockerfiles/), then the image's fallback, so a picture drawn in development looks like
// production's wherever those fonts are installed.
const FONT = "Geist, Helvetica, Arial, sans-serif"
/** The colors a map is drawn in, with `outline` for the lines between regions. */
export type MapPalette = PicturePalette & { outline: string }

const LIGHT: MapPalette = {
  background: "#ffffff",
  ink: "#171717",
  quietInk: "#525252",
  outline: "#ffffff",
  color: staticColor,
}

// Libertinus comes in regular and bold, so the page's semibold title is drawn bold and its
// medium map titles regular, as a browser picks them.
const TITLE = { size: serif(18), line: 24, weight: 700, family: SERIF }
const MAP_TITLE = { size: serif(14), line: 20, weight: 400, family: SERIF }
const LEGEND = { swatch: 16, size: 11, line: 16, gap: 4 }

function text(
  lines: string[],
  { size, line, weight, family }: { size: number; line: number; weight?: number; family?: string },
  x: number,
  y: number,
  fill: string,
  anchor: "start" | "middle" = "middle",
): string {
  return lines
    .map(
      (content, i) =>
        `<text x="${round(x)}" y="${round(y + i * line + size)}"${
          family ? ` font-family="${family}"` : ""
        } font-size="${size}"${weight ? ` font-weight="${weight}"` : ""} fill="${fill}" text-anchor="${anchor}">${escapeHTML(content)}</text>`,
    )
    .join("")
}

const ATTRIBUTE_NAME = /^[A-Za-z_][\w:.-]*$/

function attributes(attrs: Record<string, string>): string {
  return Object.entries(attrs)
    .filter(([name]) => ATTRIBUTE_NAME.test(name))
    .map(([name, value]) => ` ${name}="${escapeHTML(value)}"`)
    .join("")
}

/** One map, shaded, fitted into the box at (x, y). */
function mapMarkup(
  map: ResolvedMap,
  x: number,
  y: number,
  width: number,
  height: number,
  palette: MapPalette,
): string {
  const paths = map.paths
    .map((path) =>
      path.region
        ? `<path d="${escapeHTML(path.d)}" fill="${escapeHTML(palette.color(path.region.color))}" stroke="${escapeHTML(palette.outline)}" stroke-width="1" vector-effect="non-scaling-stroke" />`
        : `<path d="${escapeHTML(path.d)}"${attributes(path.extraAttrs)} />`,
    )
    .join("")
  const transform = map.transform ? ` transform="${escapeHTML(map.transform)}"` : ""
  return `<svg x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" viewBox="${escapeHTML(map.viewBox)}" preserveAspectRatio="xMidYMid meet"><g${transform}>${paths}</g></svg>`
}

export interface MapDrawing {
  widgetTitle?: string | null
  layout?: InteractiveMapBlock["layout"]
  scaleType: ColorScaleType
  colorBias?: number | null
  /** Resolved as the page resolves them; theme colors are drawn as the light theme's. */
  maps: ResolvedMap[]
  /**
   * A last row for a picture shared on its own: the sources on the left and the logo on the
   * right, so the picture says where it's from.
   */
  footer?: {
    sources?: readonly string[]
    /** The logo as standalone SVG markup, drawn 10 units tall. */
    logo?: string
  }
  /**
   * `@font-face` rules embedded in the picture. A browser drawing an SVG as an image loads
   * no fonts of the page's, so a picture drawn there brings its own.
   */
  fontFaces?: string
  /** The theme to draw in; the light theme's colors when left out. */
  palette?: MapPalette
}

const FOOTER = { size: serif(11), line: 16, logo: 10, family: SERIF }

/** Resolved maps drawn as one standalone SVG (the block's `interactiveMapToSVG` resolves them). */
export const drawInteractiveMapSVG = (fields: MapDrawing): string => {
  const { scaleType, maps } = fields
  const palette = fields.palette ?? LIGHT
  const inner = WIDTH - PADDING * 2
  const parts: string[] = []
  let y = PADDING

  if (fields.widgetTitle?.trim()) {
    const lines = wrap(fields.widgetTitle, TITLE.size, inner)
    parts.push(text(lines, TITLE, WIDTH / 2, y, palette.ink))
    y += lines.length * TITLE.line + GAP
  }

  // Side by side, or one under another. Maps in a row start level, under the tallest title.
  const perRow = fields.layout === "stacked" ? 1 : maps.length
  const column = (inner - GAP * (perRow - 1)) / perRow
  for (let start = 0; start < maps.length; start += perRow) {
    const row = maps.slice(start, start + perRow).map((map) => {
      const label = map.title && map.invertColors ? `${map.title} (Inverted)` : map.title
      const size = viewBoxSize(map.viewBox)
      return {
        map,
        lines: label?.trim() ? wrap(label, MAP_TITLE.size, column) : [],
        height: (column * size.height) / size.width,
      }
    })
    const titleLines = Math.max(...row.map(({ lines }) => lines.length))
    const titleHeight = titleLines ? titleLines * MAP_TITLE.line + GAP / 2 : 0
    row.forEach(({ map, lines, height }, i) => {
      const x = PADDING + i * (column + GAP)
      parts.push(text(lines, MAP_TITLE, x + column / 2, y, palette.ink))
      parts.push(mapMarkup(map, x, y + titleHeight, column, height, palette))
    })
    y += titleHeight + Math.max(...row.map(({ height }) => height)) + GAP
  }

  if (scaleType === "divergingRedBlue") {
    const legend = getDivergingRedBlueLegend(fields.colorBias)
    const swatch = (inner - LEGEND.gap * (legend.length - 1)) / legend.length
    legend.forEach(({ color, label }, i) => {
      const x = PADDING + i * (swatch + LEGEND.gap)
      parts.push(
        `<rect x="${round(x)}" y="${round(y)}" width="${round(swatch)}" height="${LEGEND.swatch}" rx="2" fill="${escapeHTML(palette.color(color))}" />`,
      )
      parts.push(text([label], LEGEND, x + swatch / 2, y + LEGEND.swatch + 2, palette.quietInk))
    })
    y += LEGEND.swatch + 2 + LEGEND.line + GAP
  }

  if (fields.footer) {
    const { sources = [], logo } = fields.footer
    const logoSize = logo ? logoBox(logo, FOOTER.logo) : null
    if (sources.length) {
      const label = `Source${sources.length > 1 ? "s" : ""}: ${sources.join(", ")}`
      const room = inner - (logoSize ? logoSize.width + GAP : 0)
      const lines = wrap(label, FOOTER.size, room)
      parts.push(text(lines, FOOTER, PADDING, y, palette.quietInk, "start"))
      y += Math.max(lines.length * FOOTER.line, FOOTER.line) + GAP
    } else if (logoSize) {
      y += FOOTER.line + GAP
    }
    if (logo && logoSize) {
      const top = y - GAP - FOOTER.line + (FOOTER.line - FOOTER.logo) / 2
      parts.push(
        `<svg x="${round(WIDTH - PADDING - logoSize.width)}" y="${round(top)}" width="${round(logoSize.width)}" height="${FOOTER.logo}" viewBox="${escapeHTML(logoSize.viewBox)}"${logoSize.fill ? ` fill="${escapeHTML(logoSize.fill)}"` : ""}>${logoSize.inner}</svg>`,
      )
    }
  }

  const height = Math.ceil(y - GAP + PADDING)
  const defs = fields.fontFaces ? `<defs><style>${fields.fontFaces}</style></defs>` : ""
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH * PIXEL_DENSITY}" height="${height * PIXEL_DENSITY}" viewBox="0 0 ${WIDTH} ${height}" font-family="${FONT}">${defs}<rect width="${WIDTH}" height="${height}" fill="${escapeHTML(palette.background)}" />${parts.join("")}</svg>`
}
