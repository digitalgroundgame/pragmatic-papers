"use client"

import { $isInlineBlockNode } from "@payloadcms/richtext-lexical/client"
import {
  $getRoot,
  $isElementNode,
  type EditorState,
  type LexicalNode,
} from "@payloadcms/richtext-lexical/lexical"
import { useLexicalComposerContext } from "@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext"
import { useSyncExternalStore } from "react"

import type { FootnoteBlock } from "@/payload-types"

import { numberFootnotes } from "./numbering"

/** One count per editor state, however many footnotes ask for theirs. */
const counted = new WeakMap<EditorState, Map<string, number>>()

const $collectFootnotes = (node: LexicalNode, found: FootnoteBlock[]): FootnoteBlock[] => {
  if ($isInlineBlockNode(node)) {
    const fields = node.getFields() as unknown as FootnoteBlock
    // Copied, because numbering writes on what it's given.
    if (fields.blockType === "footnote") found.push({ ...fields })
  }
  if ($isElementNode(node)) node.getChildren().forEach((child) => $collectFootnotes(child, found))
  return found
}

export const countFootnotes = (state: EditorState): Map<string, number> => {
  let numbers = counted.get(state)
  if (!numbers) {
    const footnotes = state.read(() => $collectFootnotes($getRoot(), []))
    numberFootnotes(footnotes)
    numbers = new Map(footnotes.flatMap(({ id, index }) => (id && index ? [[id, index]] : [])))
    counted.set(state, numbers)
  }
  return numbers
}

/** The number saving would give a footnote, from where it stands in the editor now. */
export const useEditorFootnoteNumber = (id: string | null | undefined): number | null => {
  const [editor] = useLexicalComposerContext()
  return useSyncExternalStore(
    (onChange) => editor.registerUpdateListener(onChange),
    () => (id ? (countFootnotes(editor.getEditorState()).get(id) ?? null) : null),
    () => null,
  )
}
