import type { BlocksField } from "payload"

import type { PanelBlock } from "@/payload-types"

type PanelDefault = Pick<PanelBlock, "blockType" | "source">

/** The panels each template shows where no one has chosen any. */
export const DEFAULT_ASIDES = {
  topic: [
    { blockType: "panel", source: "mostRead" },
    { blockType: "panel", source: "contributors" },
    { blockType: "panel", source: "relatedTopics" },
  ],
  article: [
    { blockType: "panel", source: "mostRead" },
    { blockType: "panel", source: "latestVolume" },
    { blockType: "panel", source: "topics" },
  ],
} as const satisfies Record<string, readonly PanelDefault[]>

/**
 * An aside: Panel blocks, defined once in the Payload config's `blocks` and referenced here by
 * slug, so every aside offers the same panels.
 */
export function asideField({
  description,
  ...field
}: Partial<Omit<BlocksField, "type" | "blocks" | "blockReferences">> & {
  description?: string
}): BlocksField {
  return {
    name: "aside",
    label: "Aside",
    labels: { singular: "Panel", plural: "Panels" },
    type: "blocks",
    blocks: [],
    blockReferences: ["panel"],
    maxRows: 6,
    ...field,
    admin: { initCollapsed: true, ...field.admin, description },
  }
}

type Panels<T> = readonly T[] | null | undefined

/**
 * Which panels a page under a section shows: its own when it has customized them (`own` is
 * then a list, even an empty one: no aside), else its section page's template, else the code's
 * defaults. Once the section page is published its template decides, even empty; the defaults
 * stand in only until then.
 */
export function inheritedAside<T>(
  own: readonly T[] | null,
  template: { aside?: Panels<T> } | null | undefined,
  defaults: readonly T[],
): readonly T[] {
  if (own) return own
  if (template) return template.aside ?? []
  return defaults
}
