import { type Role, STAFF_ROLES } from "@/access/roles"

/**
 * A doc's file in the repo, `src/docs/<area>/<section>/<slug>.md`: front matter between `---` lines,
 * then the body in Markdown. Only a flat subset of YAML is read (one `key: value` per line, a
 * string optionally in JSON quotes, `[a, b]` for a list), so GitHub still shows it as a table.
 */
export interface DocFrontMatter {
  title: string
  /** A short name for the docs sidebar; the title when left out. */
  navTitle?: string
  summary: string
  /** `YYYY-MM-DD`. */
  publishedAt: string
  /** `YYYY-MM-DD`: when it last changed in a way readers should know about, shown beside its date. */
  revisedAt?: string
  /**
   * A file beside the doc, `<slug>-hero.webp` by convention: the banner over its title, the
   * bell's thumbnail and the link preview's image. Left out, the doc has none.
   */
  heroImage?: string
  /** Needed with a hero image. */
  heroAlt?: string
  /**
   * The part of the hero image a crop keeps, such as the bell's square: `x y` in percent from
   * its top left, e.g. `0 50` for its left side. Left out, its middle.
   */
  heroFocus?: string
  audience?: Role[]
  /** Left out means shown. */
  showTableOfContents?: boolean
  /** The key of the guided tour the doc's Show me starts (see `TOURS`). */
  tour?: string
  /** Who wrote it, for its byline, when it isn't Claude: a person, or another AI tool. */
  writtenBy?: string
  /**
   * Where a site that doesn't have the doc yet puts it among its siblings: lowest first, then
   * by slug. Areas and sections give one; docs usually leave it out and sit after them by slug.
   * Editors reorder by dragging once it's seeded.
   */
  order?: number
}

export interface DocFile {
  meta: DocFrontMatter
  body: string
}

const KEYS = [
  "title",
  "navTitle",
  "summary",
  "publishedAt",
  "revisedAt",
  "heroImage",
  "heroAlt",
  "heroFocus",
  "audience",
  "showTableOfContents",
  "tour",
  "writtenBy",
  "order",
] as const satisfies (keyof DocFrontMatter)[]

const REQUIRED = ["title", "summary", "publishedAt"] as const

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A picture on a line of its own: `![alt](file)`, the file beside the doc. */
export const IMAGE_LINE = /^!\[((?:[^\]\\]|\\.)*)\]\(([^)\s]+)\)[ \t]*$/

export interface ImageLine {
  alt: string
  file: string
}

export const parseImageLine = (line: string): ImageLine | null => {
  const match = IMAGE_LINE.exec(line)
  return match ? { alt: match[1]!.replace(/\\(.)/g, "$1"), file: match[2]! } : null
}

export const formatImageLine = ({ alt, file }: ImageLine): string =>
  `![${alt.replace(/[\\\]]/g, "\\$&")}](${file})`

/** Every picture the body shows on a line of its own. */
export const imagesIn = (body: string): ImageLine[] =>
  body.split("\n").flatMap((line) => parseImageLine(line) ?? [])

/** A `heroFocus` as Media stores a focal point; null when it isn't one. */
export const parseFocus = (value: string): { focalX: number; focalY: number } | null => {
  const match = /^(\d{1,3}) (\d{1,3})$/.exec(value)
  if (!match) return null
  const [focalX, focalY] = [Number(match[1]), Number(match[2])]
  return focalX <= 100 && focalY <= 100 ? { focalX, focalY } : null
}

const parseValue = (raw: string): unknown => {
  if (raw.startsWith('"')) return JSON.parse(raw) as string
  if (raw === "true") return true
  if (raw === "false") return false
  if (raw.startsWith("[") && raw.endsWith("]")) {
    return raw
      .slice(1, -1)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return raw
}

/** Reads a doc's file; `name` says which in the errors. */
export function parseDocFile(source: string, name: string): DocFile {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source)
  if (!match) throw new Error(`${name}: no front matter (a block between --- lines at the top)`)

  const meta: Record<string, unknown> = {}
  for (const line of match[1]!.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue
    const colon = line.indexOf(":")
    if (colon < 1) throw new Error(`${name}: can't read the front matter line "${line}"`)
    const key = line.slice(0, colon).trim()
    if (!(KEYS as readonly string[]).includes(key)) {
      throw new Error(`${name}: unknown front matter key "${key}" (known: ${KEYS.join(", ")})`)
    }
    const raw = line.slice(colon + 1).trim()
    // Only `order` is a number: a title like 1984 stays text.
    meta[key] = key === "order" && /^-?\d+$/.test(raw) ? Number(raw) : parseValue(raw)
  }

  for (const key of REQUIRED) {
    if (typeof meta[key] !== "string" || !(meta[key] as string).trim()) {
      throw new Error(`${name}: front matter needs "${key}"`)
    }
  }
  if (meta.heroImage !== undefined && !String(meta.heroAlt ?? "").trim()) {
    throw new Error(`${name}: front matter needs "heroAlt" to describe the hero image`)
  }
  if (meta.heroFocus !== undefined) {
    if (meta.heroImage === undefined) {
      throw new Error(`${name}: "heroFocus" needs a hero image`)
    }
    if (!parseFocus(String(meta.heroFocus))) {
      throw new Error(`${name}: "heroFocus" should be two percentages, across then down, e.g. 0 50`)
    }
  }
  for (const key of ["publishedAt", "revisedAt"] as const) {
    if (meta[key] !== undefined && !DAY.test(String(meta[key]))) {
      throw new Error(`${name}: "${key}" should be a day, YYYY-MM-DD`)
    }
  }
  if (meta.audience !== undefined) {
    const roles: string[] = [...STAFF_ROLES, "member"]
    if (!Array.isArray(meta.audience) || meta.audience.some((role) => !roles.includes(role))) {
      throw new Error(`${name}: "audience" should be a list of roles, e.g. [writer, editor]`)
    }
  }
  if (meta.showTableOfContents !== undefined && typeof meta.showTableOfContents !== "boolean") {
    throw new Error(`${name}: "showTableOfContents" should be true or false`)
  }
  if (meta.order !== undefined && !Number.isInteger(meta.order)) {
    throw new Error(`${name}: "order" should be a whole number, e.g. 1`)
  }
  if (
    meta.writtenBy !== undefined &&
    (typeof meta.writtenBy !== "string" || !meta.writtenBy.trim())
  ) {
    throw new Error(`${name}: "writtenBy" should be a name, e.g. Jane Doe`)
  }
  if (meta.tour !== undefined && typeof meta.tour !== "string") {
    throw new Error(`${name}: "tour" should be a tour's key, e.g. articles`)
  }

  return { meta: meta as unknown as DocFrontMatter, body: source.slice(match[0].length).trim() }
}

/** Quotes a string only where the flat YAML above would misread it. */
const formatValue = (value: string | number | boolean | string[]): string => {
  if (Array.isArray(value)) return `[${value.join(", ")}]`
  if (typeof value === "boolean" || typeof value === "number") return String(value)
  const plain =
    value === value.trim() &&
    !/^["'[\]{}>|*&!%@`#,?:-]/.test(value) &&
    !/: | #/.test(value) &&
    !/^(true|false|null|~|yes|no|on|off)$/i.test(value)
  return plain ? value : JSON.stringify(value)
}

export function formatDocFile({ meta, body }: DocFile): string {
  const lines = KEYS.flatMap((key) => {
    const value = meta[key]
    if (value === undefined || (Array.isArray(value) && !value.length)) return []
    return [`${key}: ${formatValue(value)}`]
  })
  return `---\n${lines.join("\n")}\n---\n\n${body.trim()}\n`
}
