import type { FootnoteBlock, FootnotesField } from "@/payload-types"

const getDedupeKey = (fields: FootnoteBlock): string => {
  if (!fields.attributionEnabled || !fields.link) {
    return fields.note
  }
  if (fields.link.type === "custom") {
    return `${fields.note}|${fields.link.url ?? ""}`
  }
  const ref = fields.link.reference
  if (!ref) return `${fields.note}|`
  // Unpopulated in a beforeChange hook (a bare id), populated when read back at depth > 0
  const value: unknown = ref.value
  const refId =
    typeof value === "number" || typeof value === "string"
      ? value
      : ((value as { id?: number | string } | null)?.id ?? "")
  // Ids are per-collection, so pages:7 and articles:7 are different documents
  return `${fields.note}|${ref.relationTo}:${refId}`
}

/**
 * Numbers an article's footnotes, given in reading order, and returns the ones its list shows.
 * Writes `index` on every footnote, and copies a linked footnote's text from its source, so pass
 * copies where the originals must not change.
 */
export const numberFootnotes = (collected: FootnoteBlock[]): NonNullable<FootnotesField> => {
  const originals = new Map<string, FootnoteBlock>()
  for (const fields of collected) {
    if (!fields.sourceId && fields.id) originals.set(fields.id, fields)
  }

  const result: NonNullable<FootnotesField> = []
  const seen = new Map<string, number>()

  for (const fields of collected) {
    if (fields.sourceId) {
      const source = originals.get(fields.sourceId)
      if (source) {
        fields.note = source.note
        fields.attributionEnabled = source.attributionEnabled
        fields.link = source.link
      } else {
        // Orphaned reference: promote to standalone original
        fields.sourceId = null
      }
    }

    const key = getDedupeKey(fields)
    const index = seen.get(key)
    if (index !== undefined) {
      fields.index = index
    } else {
      fields.index = seen.size + 1
      seen.set(key, fields.index)
      result.push(fields as NonNullable<FootnotesField>[number])
    }
  }

  return result
}
