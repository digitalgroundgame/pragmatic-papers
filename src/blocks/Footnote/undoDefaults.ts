import { InlineBlockNode } from "@payloadcms/richtext-lexical/client"
import {
  $addUpdateTag,
  $getNodeByKey,
  $hasUpdateTag,
  HISTORY_MERGE_TAG,
  type LexicalEditor,
  SKIP_DOM_SELECTION_TAG,
} from "@payloadcms/richtext-lexical/lexical"

import { isRecord } from "@/utilities/isRecord"

/** Whether `next` still has every value set in `previous`, whatever it adds. */
export const keepsValues = (previous: unknown, next: unknown): boolean => {
  if (previous === undefined || previous === null || previous === "") return true
  if (isRecord(previous) && isRecord(next)) {
    return Object.keys(previous).every((key) => keepsValues(previous[key], next[key]))
  }
  return Object.is(previous, next)
}

/**
 * Keeps undo working after an inline block is inserted. Payload fetches a new block's default
 * fields and writes them into the node as an undo step of its own, and writes them again
 * whenever that step is undone, so undo never gets past it. Merging that write into the
 * current step leaves the insert as the one thing to undo.
 */
export const registerUndoDefaults = (editor: LexicalEditor): (() => void) => {
  // Fields Payload has already written once. Saving a block's form is tagged like the defaults,
  // and comes after them, so a write that adds to these is an edit and stays its own step.
  const written = new WeakSet<object>()

  return editor.registerNodeTransform(InlineBlockNode, (node) => {
    // Payload tags its own writes to a block's fields with this; typing beside one has no tag.
    if (!$hasUpdateTag(SKIP_DOM_SELECTION_TAG)) return
    const next = node.getFields()
    const previous = editor
      .getEditorState()
      .read(() => $getNodeByKey<InlineBlockNode>(node.getKey())?.getFields())
    written.add(next)
    if (!previous || !keepsValues(previous, next)) return
    // Payload writes the same fields again after an edit or an undo, which is no step either.
    if (!written.has(previous) || keepsValues(next, previous)) $addUpdateTag(HISTORY_MERGE_TAG)
  })
}
