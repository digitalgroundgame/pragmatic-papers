import { INSERT_INLINE_BLOCK_COMMAND, InlineBlockNode } from "@payloadcms/richtext-lexical/client"
import {
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_LOW,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type TextNode,
} from "@payloadcms/richtext-lexical/lexical"

/**
 * A footnote sits against the word it follows (`word[1]`), but writers type a
 * space before inserting one, since the `/` menu only opens after a space. So
 * inserting a footnote removes the one plain space right before it. Only an
 * insert does this: loading, pasting and undo leave stored text alone, and a
 * non-breaking space or a second space is kept.
 */

/** How a deleted space looked, so it can be put back the same. */
export interface TrimmedSpace {
  format: number
  style: string
}

/** Deletes `text`'s character at `offset` when it's a plain space, and returns how it looked. */
const $deleteSpaceAt = (text: TextNode, offset: number): TrimmedSpace | null => {
  if (offset < 0 || text.getTextContent()[offset] !== " ") return null
  const space = { format: text.getFormat(), style: text.getStyle() }
  if (text.getTextContentSize() === 1) {
    text.remove()
    return space
  }
  const selection = $getSelection()
  text.spliceText(offset, 1, "")
  // spliceText leaves a caret in this node where it was, which may now be past its end.
  if ($isRangeSelection(selection)) {
    for (const point of [selection.anchor, selection.focus]) {
      if (point.key === text.getKey() && point.offset > offset) {
        point.set(point.key, point.offset - 1, "text")
      }
    }
  }
  return space
}

/** The text a reader sees last in `node`: itself, or the end of a link or other inline element. */
const $lastText = (node: LexicalNode | null): TextNode | null => {
  let current = node
  while ($isElementNode(current) && current.isInline()) current = current.getLastChild()
  return $isTextNode(current) && current.isSimpleText() ? current : null
}

const $deleteLastSpace = (node: LexicalNode | null): TrimmedSpace | null => {
  const text = $lastText(node)
  return text && $deleteSpaceAt(text, text.getTextContentSize() - 1)
}

/** Removes one plain space from the end of the text right before `node`. */
export const $trimSpaceBefore = (node: LexicalNode): TrimmedSpace | null =>
  $deleteLastSpace(node.getPreviousSibling())

/** Removes one plain space right before a collapsed caret, and returns how it looked. */
export const $trimSpaceBeforeSelection = (): TrimmedSpace | null => {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null
  const { offset } = selection.anchor
  const node = selection.anchor.getNode()
  if ($isTextNode(node)) {
    if (offset === 0) return $trimSpaceBefore(node)
    return node.isSimpleText() ? $deleteSpaceAt(node, offset - 1) : null
  }
  if (!$isElementNode(node) || offset === 0) return null
  return $deleteLastSpace(node.getChildAtIndex(offset - 1))
}

/**
 * Trims the space before a footnote inserted from the `/` menu or the toolbar.
 * Both dispatch Payload's insert command, whose own handler runs after this one
 * in the same update, so one undo restores the space with the insert.
 *
 * `trimmed` collects the space each footnote lost, so it can be put back if the
 * footnote is given up on.
 */
export const registerFootnoteSpaceTrim = (
  editor: LexicalEditor,
  trimmed: Map<NodeKey, TrimmedSpace>,
): (() => void) => {
  let justTrimmed: TrimmedSpace | null = null
  const stopTrimming = editor.registerCommand(
    INSERT_INLINE_BLOCK_COMMAND,
    (fields) => {
      const isFootnote = (fields as { blockType?: string } | undefined)?.blockType === "footnote"
      justTrimmed = isFootnote ? $trimSpaceBeforeSelection() : null
      return false
    },
    COMMAND_PRIORITY_LOW,
  )
  // Payload creates the node after the command above, and transforms run at the end of that update.
  const stopMarking = editor.registerNodeTransform(InlineBlockNode, (node) => {
    // Trimming can touch a block that was already there, right before the space.
    if (!justTrimmed || editor.getEditorState()._nodeMap.has(node.getKey())) return
    trimmed.set(node.getKey(), justTrimmed)
    justTrimmed = null
  })
  return () => {
    stopTrimming()
    stopMarking()
  }
}
