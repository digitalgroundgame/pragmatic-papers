import type { SerializedLexicalNode } from "../richtext"

/**
 * Creates an inline math block node (renders LaTeX within a paragraph)
 */
export function createMathInlineBlock(math: string): SerializedLexicalNode {
  return {
    type: "inlineBlock",
    fields: {
      blockType: "inlineMathBlock",
      math,
    },
    format: "",
    version: 1,
  } as SerializedLexicalNode
}

/**
 * Creates a display math block node (renders LaTeX as a standalone block)
 */
export function createMathDisplayBlock(math: string): SerializedLexicalNode {
  return {
    type: "block",
    fields: {
      blockType: "displayMathBlock",
      math,
    },
    format: "",
    version: 2,
  } as SerializedLexicalNode
}
