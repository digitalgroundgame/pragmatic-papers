import type { FootnoteBlock } from "@/payload-types"

/** Where a source is cited in the text: each citation's anchor id, in reading order. */
export type Citations = Record<number, string[]>

interface Node {
  type?: string
  fields?: Partial<FootnoteBlock> & { citationId?: string }
  children?: unknown
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz"

/** The letter the Sources list shows for a source's `n`th citation (from 1). */
export const citationLetter = (n: number): string => LETTERS[n - 1] ?? String(n)

/**
 * The anchor id of a source's `n`th citation (from 1), lettered like its link back:
 * `footnote-ref-3`, then `footnote-ref-3b`, `footnote-ref-3c`. Not `-2`: that's how the
 * table of contents tells apart headings with the same slug.
 */
export const citationId = (index: number, n: number): string =>
  n === 1 ? `footnote-ref-${index}` : `footnote-ref-${index}${citationLetter(n)}`

/**
 * Numbers each footnote marker in an article's rich text by how often its source has been
 * cited so far, so a source cited twice gets two anchors the list can link back to. Stamps
 * the id on the marker's fields (`citationId`, which the Footnote block renders) and
 * returns every source's anchors. Running it again stamps the same ids.
 */
export function stampCitations(content: unknown): Citations {
  const citations: Citations = {}
  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object") return
    const { type, fields, children } = node as Node
    if (type === "inlineBlock" && fields?.blockType === "footnote") {
      const index = fields.index
      if (typeof index === "number") {
        const ids = (citations[index] ??= [])
        fields.citationId = citationId(index, ids.length + 1)
        ids.push(fields.citationId)
      }
    }
    if (Array.isArray(children)) children.forEach(visit)
  }
  visit((content as { root?: unknown } | null | undefined)?.root)
  return citations
}
