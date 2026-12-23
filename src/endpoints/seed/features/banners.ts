import type { SerializedLexicalNode } from "../richtext"
import { createRichTextFromString } from "../richtext"

export const createBannerBlock = (
  style: "info" | "warning" | "error" | "success",
  message: string,
): SerializedLexicalNode => {
  const node = {
    type: "block",
    fields: {
      blockType: "banner",
      style,
      content: createRichTextFromString(message),
    },
    format: "",
    version: 2,
  }
  return node
}
