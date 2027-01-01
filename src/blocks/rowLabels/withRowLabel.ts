import { type Block, formatLabels } from "payload"

/**
 * A layout block whose collapsed row says what it holds. Applied where a `blocks` field lists
 * it, not in the block's config: rich text uses a block's `Label` too, but gives it no row to
 * read, which would break the block's name box.
 */
export function withRowLabel(block: Block): Block {
  const singular = block.labels?.singular ?? formatLabels(block.slug).singular
  return {
    ...block,
    admin: {
      ...block.admin,
      components: {
        ...block.admin?.components,
        Label: {
          path: "@/blocks/rowLabels#BlockRowLabel",
          clientProps: { name: typeof singular === "string" ? singular : block.slug },
        },
      },
    },
  }
}
