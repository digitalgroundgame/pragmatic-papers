import { numberFootnotes } from "@/blocks/Footnote/numbering"
import type { Article, FootnoteBlock, FootnotesField } from "@/payload-types"
import type { SerializedInlineBlockNode } from "@payloadcms/richtext-lexical"
import type {
  SerializedEditorState,
  SerializedLexicalNode,
} from "@payloadcms/richtext-lexical/lexical"
import type { CollectionBeforeChangeHook } from "payload"

/** The editor content's footnotes in reading order: the content's own objects, not copies. */
export const findFootnotes = (editorState?: SerializedEditorState | null): FootnoteBlock[] => {
  const rootChildren = editorState?.root?.children
  if (!Array.isArray(rootChildren)) return []

  const found: FootnoteBlock[] = []
  const visit = (node: SerializedLexicalNode): void => {
    if (!node || typeof node !== "object") return
    if (node.type === "inlineBlock") {
      const { fields } = node as SerializedInlineBlockNode<FootnoteBlock>
      if (fields.blockType === "footnote") found.push(fields)
    }
    if ("children" in node && Array.isArray(node.children)) node.children.forEach(visit)
  }
  rootChildren.forEach(visit)
  return found
}

export const collectFootnotes = (editorState?: SerializedEditorState): FootnotesField => {
  const found = findFootnotes(editorState)
  for (const fields of found) {
    if (!fields.id) fields.id = crypto.randomUUID()
  }
  return numberFootnotes(found)
}

export const generateFootnotes: CollectionBeforeChangeHook<Article> = ({ data }) => {
  if (data?.content) {
    data.footnotes = collectFootnotes(data.content as SerializedEditorState | undefined)
  }
  return data
}
