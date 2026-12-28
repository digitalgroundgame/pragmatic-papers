/** The colors a picture is drawn in: the theme the page is showing, or a light default. */
export interface PicturePalette {
  background: string
  ink: string
  quietInk: string
  /** A color as the page names it (`var(--chart-blue-4)`), resolved to a plain color. */
  color: (color: string) => string
}

/** The article's serif, embedded by a download and installed by the deployed image. */
export const SERIF = "'Libertinus Serif', Georgia, 'Times New Roman', serif"

/** A coordinate to two decimals, which is all an SVG needs. */
export const round = (n: number): number => Math.round(n * 100) / 100

/** A serif size scaled as the page scales Libertinus (112%, `size-adjust` in fonts.ts). */
export const serif = (size: number): number => round(size * 1.12)

/** A viewBox's size, or a square when it can't be read. */
export function viewBoxSize(viewBox: string): { width: number; height: number } {
  const [, , width, height] = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  return width && height && width > 0 && height > 0 ? { width, height } : { width: 1, height: 1 }
}

export interface LogoBox {
  viewBox: string
  /** Its width when drawn `height` units tall. */
  width: number
  /** The fill its parts inherit from the outer `<svg>`, if it sets one. */
  fill: string | undefined
  /** The markup inside its `<svg>`. */
  inner: string
}

/** A standalone logo's parts, to nest it in a picture `height` units tall. */
export function logoBox(logo: string, height: number): LogoBox | null {
  const open = /^\s*<svg\b([^>]*)>/i.exec(logo)
  const close = logo.lastIndexOf("</svg>")
  if (!open || close < 0) return null
  const viewBox = /\bviewBox="([^"]+)"/.exec(open[1] ?? "")?.[1]
  if (!viewBox) return null
  const size = viewBoxSize(viewBox)
  return {
    viewBox,
    width: (height * size.width) / size.height,
    fill: /\bfill="([^"]+)"/.exec(open[1] ?? "")?.[1],
    inner: logo.slice(open[0].length, close),
  }
}

/** Break text into lines that fit `width`, judging by an average character's width. */
export function wrap(text: string, size: number, width: number): string[] {
  const perLine = Math.max(8, Math.floor(width / (size * 0.6)))
  const lines: string[] = []
  let line = ""
  for (const word of text.trim().split(/\s+/)) {
    if (line && line.length + 1 + word.length > perLine) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Roughly how wide text sets in Geist, which is enough to lay a legend out in a row. */
export const textWidth = (text: string, size: number): number => text.length * size * 0.56
