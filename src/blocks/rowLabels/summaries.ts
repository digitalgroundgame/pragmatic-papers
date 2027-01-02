import { type DocRef, docRef, shorten } from "@/fields/rowLabel/readRow"
import { isRecord } from "@/utilities/isRecord"

/** What blocks inside rich text are called in a summary. */
const NESTED_BLOCK_NAMES: Record<string, string> = {
  cta: "Call to Action",
  merch: "Merch",
  newsletterSignup: "Newsletter Signup",
}

const COLUMN_SIZES: Record<string, string> = {
  oneThird: "One third",
  half: "Half",
  twoThirds: "Two thirds",
  full: "Full width",
}

const TEXT_MAX = 48

const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(isRecord) : []

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "")

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const richTextNodes = (value: unknown): Record<string, unknown>[] =>
  isRecord(value) && isRecord(value.root) ? list(value.root.children) : []

const INLINE_TYPES = new Set(["text", "linebreak", "tab", "link", "autolink"])

/** A node's first line with text in it: one list item or table cell, not all of them run together. */
function lineOf(node: Record<string, unknown>): string {
  if (node.type === "text") return typeof node.text === "string" ? node.text : ""
  if (node.type === "linebreak" || node.type === "tab") return " "
  const children = list(node.children)
  const lines = children.map(lineOf)
  return children.some(({ type }) => INLINE_TYPES.has(String(type)))
    ? lines.join("")
    : (lines.find((line) => line.trim()) ?? "")
}

const firstLine = (value: unknown): string =>
  shorten(
    richTextNodes(value)
      .filter((node) => node.type !== "block")
      .map((node) => lineOf(node).replace(/\s+/g, " ").trim())
      .find(Boolean) ?? "",
    TEXT_MAX,
  )

type Summarize = (block: Record<string, unknown>) => string

const SUMMARIES: Record<string, Summarize> = {
  cta: ({ richText, links }) => {
    const labels = list(links)
      .map(({ link }) => (isRecord(link) ? text(link.label) : ""))
      .filter(Boolean)
    return [firstLine(richText), labels.length ? `button: ${labels.join(", ")}` : ""]
      .filter(Boolean)
      .join(", ")
  },
  newsletterSignup: ({ heading }) => text(heading),
  merch: ({ heading }) => text(heading),
  contributors: ({ title, people }) =>
    [text(title), count(Array.isArray(people) ? people.length : 0, "person", "people")]
      .filter(Boolean)
      .join(", "),
  collectionGrid: ({ slots }) => count(list(slots).length, "slot"),
  timeline: ({ title, events }) =>
    [text(title), count(list(events).length, "event")].filter(Boolean).join(", "),
  volumeView: ({ populateBy, selectedDocs, limit }) =>
    populateBy === "selection"
      ? `${count(Array.isArray(selectedDocs) ? selectedDocs.length : 0, "volume")} picked by hand`
      : typeof limit === "number"
        ? `Latest ${count(limit, "volume")}`
        : "Latest volumes",
}

/** Rich text in a few words: its first line of text, then the blocks in it. */
export function summarizeRichText(value: unknown): string {
  const blocks = richTextNodes(value)
    .filter((node) => node.type === "block")
    .map(({ fields }) => {
      const block = isRecord(fields) ? fields : {}
      const slug = text(block.blockType)
      const name = NESTED_BLOCK_NAMES[slug] ?? slug
      const detail = SUMMARIES[slug]?.(block)
      return detail ? `${name} (${detail})` : name
    })
  return [firstLine(value), ...blocks].filter(Boolean).join(" + ")
}

export function summarizeColumn(column: unknown): string {
  if (!isRecord(column)) return ""
  const size = COLUMN_SIZES[text(column.size)]
  return [size, summarizeRichText(column.richText) || "Empty"].filter(Boolean).join(": ")
}

function summarizeColumns(columns: unknown): string {
  const contents = list(columns).map(({ richText }) => summarizeRichText(richText) || "Empty")
  if (contents.length === 0) return "No columns"
  return contents.length === 1
    ? contents.join("")
    : `${count(contents.length, "column")}: ${contents.join(" | ")}`
}

/** One line on what a layout block holds, or "" for a block with nothing to say. */
export function summarizeBlock(block: unknown): string {
  if (!isRecord(block)) return ""
  const slug = text(block.blockType)
  return slug === "content" ? summarizeColumns(block.columns) : (SUMMARIES[slug]?.(block) ?? "")
}

/** The document a block is there to show, for a block whose own fields say nothing in words. */
export function docInBlock(block: unknown): DocRef | undefined {
  if (!isRecord(block)) return undefined
  if (block.blockType === "mediaBlock") return docRef(block.media, "media")
  if (block.blockType === "formBlock") return docRef(block.form, "forms")
  return undefined
}
