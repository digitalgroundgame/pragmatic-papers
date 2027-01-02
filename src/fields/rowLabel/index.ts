import type { RowPart } from "./readRow"

interface RowLabelConfig {
  path: string
  clientProps: { name: string; parts: RowPart[] }
}

/**
 * An array field's `RowLabel`: what the row is, its number, and what's in it, so an editor can
 * find a row without opening each one. `parts` are read in order and joined, empty ones left out.
 */
export const rowLabel = (name: string, parts: RowPart[]): RowLabelConfig => ({
  path: "@/fields/rowLabel/RowLabel#FieldsRowLabel",
  clientProps: { name, parts },
})
