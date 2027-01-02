"use client"

import { $isInlineBlockNode } from "@payloadcms/richtext-lexical/client"
import {
  $createTextNode,
  HISTORY_MERGE_TAG,
  type LexicalEditor,
  type NodeKey,
} from "@payloadcms/richtext-lexical/lexical"
import { $dfs } from "@payloadcms/richtext-lexical/lexical/utils"
import { useModal } from "@payloadcms/ui"
import { useEffect, useRef } from "react"

import type { FootnoteBlock } from "@/payload-types"

import { registerFootnoteSpaceTrim, type TrimmedSpace } from "./trimSpace"

/** In the slug Payload gives an inline block's form, which ends with the block's id. */
const FORM_SLUG = "lexical-inlineBlocks-create-"

const isEmpty = ({ note, sourceId, link }: Partial<FootnoteBlock>): boolean =>
  !note?.trim() && !sourceId && !link?.url && !link?.reference

/** Removes the footnote whose form just closed if it cites nothing, giving back a trimmed space. */
const removeIfEmpty = (
  editor: LexicalEditor,
  slug: string,
  trimmed: Map<NodeKey, TrimmedSpace>,
): void => {
  editor.update(
    () => {
      for (const { node } of $dfs()) {
        if (!$isInlineBlockNode(node)) continue
        const fields = node.getFields() as Partial<FootnoteBlock>
        if (fields.blockType !== "footnote" || !fields.id || !slug.endsWith(`-${fields.id}`)) {
          continue
        }
        const space = trimmed.get(node.getKey())
        trimmed.delete(node.getKey())
        if (!isEmpty(fields)) continue
        if (space) {
          const text = $createTextNode(" ").setFormat(space.format).setStyle(space.style)
          node.replace(text).selectEnd()
        } else {
          node.remove()
        }
      }
    },
    // Merged into the insert, so undo never brings the empty footnote back.
    { tag: HISTORY_MERGE_TAG },
  )
}

/** The block forms that closed since the last call. `open` carries the open ones between calls. */
const takeClosed = (
  modalState: ReturnType<typeof useModal>["modalState"],
  open: Set<string>,
): string[] => {
  const closed: string[] = []
  for (const [slug, modal] of Object.entries(modalState)) {
    if (!slug.includes(FORM_SLUG)) continue
    if (modal?.isOpen) open.add(slug)
    else if (open.delete(slug)) closed.push(slug)
  }
  return closed
}

/**
 * Payload inserts a footnote before it opens the form, and has no cancel: closing the form
 * without saving would leave the empty footnote in the article.
 */
export const useRemoveEmptyFootnotes = (editor: LexicalEditor): void => {
  const { modalState } = useModal()
  const open = useRef(new Set<string>())
  const trimmed = useRef(new Map<NodeKey, TrimmedSpace>())

  useEffect(() => registerFootnoteSpaceTrim(editor, trimmed.current), [editor])

  useEffect(() => {
    for (const slug of takeClosed(modalState, open.current)) {
      // Payload puts the caret back a moment after the form closes. Removing the footnote
      // before that would leave its saved caret pointing past the end of the line.
      setTimeout(() => removeIfEmpty(editor, slug, trimmed.current), 20)
    }
  }, [editor, modalState])
}
