import { $isAutoLinkNode } from "@payloadcms/richtext-lexical/client"
import { $isTextNode, type LexicalNode, type TextNode } from "@payloadcms/richtext-lexical/lexical"

const SHORTCUT_REGEX = /\[\^([^\]]+)\]/
const OPENING = "[^"

/**
 * Finds a shortcode the editor split while it was typed: a URL becomes a link as soon as
 * something follows it, so `[^See https://example.com, p. 4]` is text, a link, then text.
 * `last` holds the closing bracket.
 */
const $findSplit = (last: TextNode) => {
  const lastText = last.getTextContent()
  const end = lastText.indexOf("]")
  if (end < 0 || lastText.slice(0, end).includes(OPENING)) return null

  let note = lastText.slice(0, end)
  const between: LexicalNode[] = []
  for (let node = last.getPreviousSibling(); node; node = node.getPreviousSibling()) {
    const text = node.getTextContent()
    if ($isTextNode(node) && node.isSimpleText()) {
      const start = text.lastIndexOf(OPENING)
      if (text.lastIndexOf("]") > start) return null
      if (start >= 0) {
        return { first: node, start, between, end, note: text.slice(start + OPENING.length) + note }
      }
    } else if (!$isAutoLinkNode(node)) {
      return null
    }
    note = text + note
    between.push(node)
  }
  return null
}

/**
 * Finds a finished `[^note]` that ends in `textNode`. Returns the note and the one text node
 * now holding the shortcode, for the caller to replace.
 */
export const $takeShortcut = (textNode: TextNode): { note: string; node: TextNode } | null => {
  const match = SHORTCUT_REGEX.exec(textNode.getTextContent())
  if (match) {
    const note = match[1]!.trim()
    if (!note) return null
    const parts = textNode.splitText(match.index, match.index + match[0].length)
    const node = parts[match.index > 0 ? 1 : 0]
    return node ? { note, node } : null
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
