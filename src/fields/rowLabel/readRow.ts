import { formatLongDate } from "@/utilities/formatDate"
import { isRecord } from "@/utilities/isRecord"

/** One thing a row's label shows. */
export interface RowPart {
  /** The field's path in the row (`link.label`), or several: the first one filled in is shown. */
  path: string | string[]
  /** A date in words, or a `link` field: its label, else its custom URL. */
  as?: "date" | "link"
  /** What a select's values are called. */
  options?: Record<string, string>
}

const TEXT_MAX = 80

/** Cut at a word, so a label stays on one line. */
export const shorten = (text: string, max = TEXT_MAX): string =>
  text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`

/** A link keeps its URL when it's switched to a page, so its type decides whether that's shown. */
const linkParts = (link: unknown): RowPart => ({
  path: isRecord(link) && link.type === "custom" ? ["label", "url"] : "label",
})

const at = (row: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), row)

function readPart(row: unknown, { path, as, options }: RowPart): string {
  for (const value of [path].flat().map((p) => at(row, p))) {
    if (as === "link") return readPart(value, linkParts(value))
    if (as === "date") {
      const date = formatLongDate(value as string | Date | null | undefined, { month: "short" })
      if (date) return date
    } else if (typeof value === "number") {
      return String(value)
    } else if (typeof value === "string" && value.trim()) {
      return options?.[value] ?? shorten(value.replace(/\s+/g, " ").trim())
    }
  }
  return ""
}

/**
 * What a row's label shows, in order. A form holds only a relationship's id, and a request per row
 * for its title isn't worth it, so documents are left out. A label drawn on the server can show one (`SlotRowLabel`).
 */
export const readRow = (row: unknown, parts: RowPart[]): string[] =>
  parts.map((part) => readPart(row, part)).filter(Boolean)
