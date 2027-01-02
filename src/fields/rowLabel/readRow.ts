import { formatLongDate } from "@/utilities/formatDate"
import { isRecord } from "@/utilities/isRecord"

/** One thing a row's label shows. */
export interface RowPart {
  /** The field's path in the row (`link.label`), or several: the first one filled in is shown. */
  path: string | string[]
  /** A date in words, or a `link` field: its label, else where it goes. */
  as?: "date" | "link"
  /** What a select's values are called. */
  options?: Record<string, string>
  /** The collection an upload or a relationship to one collection points at. */
  relationTo?: string
}

/** A document whose title the label shows. */
export interface DocRef {
  relationTo: string
  id: number
}

const TEXT_MAX = 80

/** Cut at a word, so a label stays on one line. */
export const shorten = (text: string, max = TEXT_MAX): string =>
  text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`

/** A link keeps its page when it's switched to a custom URL, so its type decides which is shown. */
const linkParts = (link: unknown): RowPart => ({
  path: ["label", isRecord(link) && link.type === "custom" ? "url" : "reference"],
})

const at = (row: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), row)

/** A relationship's stored value as a reference, whether it names its collection or not. */
export function docRef(value: unknown, relationTo?: string): DocRef | undefined {
  if (isRecord(value)) {
    return typeof value.relationTo === "string" ? docRef(value.value, value.relationTo) : undefined
  }
  return typeof value === "number" && relationTo ? { relationTo, id: value } : undefined
}

function readPart(row: unknown, { path, as, options, relationTo }: RowPart): string | DocRef {
  for (const value of [path].flat().map((p) => at(row, p))) {
    if (as === "link") return readPart(value, linkParts(value))
    const doc = docRef(value, relationTo)
    if (doc) return doc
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

/** What a row's label shows, in order: text, and documents whose titles are still to be fetched. */
export const readRow = (row: unknown, parts: RowPart[]): (string | DocRef)[] =>
  parts.map((part) => readPart(row, part)).filter((part) => part !== "")
