import type { BlocksField } from "payload"

import type { PanelBlock } from "@/payload-types"

type PanelDefault = Pick<PanelBlock, "blockType" | "source">

/** The panels each template shows where no one has chosen any. */
export const DEFAULT_ASIDES = {
  topic: [
    { blockType: "panel", source: "mostRead" },
    { blockType: "panel", source: "contributors" },
    { blockType: "panel", source: "relatedTopics" },
    { blockType: "panel", source: "newsletter" },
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
