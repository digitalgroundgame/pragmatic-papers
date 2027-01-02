import { $isAutoLinkNode } from "@payloadcms/richtext-lexical/client"
import { $isTextNode, type LexicalNode, type TextNode } from "@payloadcms/richtext-lexical/lexical"

const OPENING = "[^"

/** Where the `]` that ends a note is: brackets inside the note are matched in pairs. -1 if open. */
const findEnd = (text: string): number => {
  let depth = 1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "[") depth += 1
    if (text[i] === "]") depth -= 1
    if (depth === 0) return i
  }
  return -1
}

/** Every `[^` in the text, with what follows it and where its note ends. */
const findOpenings = (text: string) =>
  [...text.matchAll(/\[\^/g)].map(({ index }) => {
    const rest = text.slice(index + OPENING.length)
    return { start: index, rest, end: findEnd(rest) }
  })

/** The note still being typed at the end of the text, if there is one. */
export const findUnfinishedNote = (text: string): { start: number; note: string } | null => {
  const open = findOpenings(text)
    .filter(({ end }) => end < 0)
    .at(-1)
  return open ? { start: open.start, note: open.rest } : null
}

/**
 * Finds a shortcode the editor split while it was typed: a URL becomes a link as soon as
 * something follows it, so `[^See https://example.com, p. 4]` is text, a link, then text.
 * `last` holds the closing bracket.
 */
const $findSplit = (last: TextNode) => {
  const lastText = last.getTextContent()
  if (!lastText.includes("]")) return null

  let before = ""
  const between: LexicalNode[] = []
  for (let node = last.getPreviousSibling(); node; node = node.getPreviousSibling()) {
    const text = node.getTextContent()
    if ($isTextNode(node) && node.isSimpleText()) {
      const start = text.lastIndexOf(OPENING)
      if (start >= 0) {
        before = text.slice(start + OPENING.length) + before
        const length = findEnd(before + lastText)
        const end = length - before.length
        // Below zero, the note is unfinished or ended before the last text.
        if (end < 0) return null
        return { first: node, start, between, end, note: (before + lastText).slice(0, length) }
      }
    } else if (!$isAutoLinkNode(node)) {
      return null
    }
    before = text + before
    between.push(node)
  }
  return null
}

/**
 * Finds a finished `[^note]` that ends in `textNode`. Returns the note and the one text node
 * now holding the shortcode, for the caller to replace.
 */
export const $takeShortcut = (textNode: TextNode): { note: string; node: TextNode } | null => {
  const whole = findOpenings(textNode.getTextContent()).find(
    ({ rest, end }) => end >= 0 && rest.slice(0, end).trim(),
  )
  if (whole) {
    const { start, rest, end } = whole
    const parts = textNode.splitText(start, start + OPENING.length + end + 1)
    const node = parts[start > 0 ? 1 : 0]
    return node ? { note: rest.slice(0, end).trim(), node } : null
  }

  const split = $findSplit(textNode)
  const note = split?.note.trim()
  if (!split || !note) return null
  const { first, start, between, end } = split
  const node = start > 0 ? first.splitText(start)[1] : first
  if (!node) return null
  for (const inner of between) inner.remove()
  textNode.splitText(end + 1)[0]?.remove()
  return { note, node }
}
