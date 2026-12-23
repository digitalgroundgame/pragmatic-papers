import type { SerializedLexicalNode } from "../richtext"

/**
 * Helper to create a media collage block
 */
export function createMediaCollageBlock(
  mediaIds: number[],
  layout: "grid" | "carousel" = "grid",
): SerializedLexicalNode {
  const node = {
    type: "block",
    fields: {
      blockType: "mediaCollage",
      layout,
      images: mediaIds.map((id) => ({
        media: id,
      })),
    },
    format: "",
    version: 2,
  }
  return node
}
