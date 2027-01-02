import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isTextNode,
  createEditor,
  type LexicalNode,
} from "@payloadcms/richtext-lexical/lexical"
import { $createAutoLinkNode, AutoLinkNode } from "@payloadcms/richtext-lexical/lexical/link"
import { describe, expect, it, vi } from "vitest"

import { $takeShortcut } from "@/blocks/Footnote/shortcutText"

// Payload's client entry loads its whole editor, stylesheets included. Its autolink check is
// swapped for Lexical's own, which these links are made with.
vi.mock("@payloadcms/richtext-lexical/client", async () => {
  const { $isAutoLinkNode } = await import("@payloadcms/richtext-lexical/lexical/link")
  return { $isAutoLinkNode }
})

const text = (value: string) => () => $createTextNode(value)
const url = (value: string) => () => $createAutoLinkNode(value).append($createTextNode(value))

/** Takes the shortcode ending in the paragraph's last text, and marks where it was with `*`. */
const take = (...nodes: (() => LexicalNode)[]) => {
  const editor = createEditor({
    nodes: [AutoLinkNode],
    onError: (error) => {
      throw error
    },
  })
  let note: string | undefined
  editor.update(
    () => {
      const children = nodes.map((make) => make())
      $getRoot().append($createParagraphNode().append(...children))
      const last = children.at(-1)
      if (!$isTextNode(last)) throw new Error("The last node must be text")
      const found = $takeShortcut(last)
      note = found?.note
      found?.node.replace($createTextNode("*"))
    },
    { discrete: true },
  )
  return { note, left: editor.getEditorState().read(() => $getRoot().getTextContent()) }
}

describe("$takeShortcut", () => {
  it("takes a note typed as one piece of text", () => {
    expect(take(text("word [^ a note ] after"))).toEqual({ note: "a note", left: "word * after" })
  })

  it("takes a note at the start of a paragraph", () => {
    expect(take(text("[^note]"))).toEqual({ note: "note", left: "*" })
  })

  it("takes a note whose URL became a link", () => {
    expect(take(text("word [^See "), url("https://example.com"), text(", p. 4] after"))).toEqual({
      note: "See https://example.com, p. 4",
      left: "word * after",
    })
  })

  it("takes a note that starts its paragraph and has two links", () => {
    expect(
      take(text("[^"), url("https://a.com"), text(", "), url("https://b.com"), text(" x]")),
    ).toEqual({ note: "https://a.com, https://b.com x", left: "*" })
  })

  it("keeps brackets inside a note", () => {
    expect(take(text("word [^He [sic] said [x[y]]] after"))).toEqual({
      note: "He [sic] said [x[y]]",
      left: "word * after",
    })
  })

  it("keeps brackets on both sides of a link", () => {
    expect(
      take(text("word [^See [a] "), url("https://a.com/[b]"), text(", [c] p. 4] after")),
    ).toEqual({ note: "See [a] https://a.com/[b], [c] p. 4", left: "word * after" })
  })

  it("takes a finished note after a stray opening", () => {
    expect(take(text("a [^ b [^note] c"))).toEqual({ note: "note", left: "a [^ b * c" })
  })

  it.each([
    ["a note whose inner bracket just closed", [text("word [^He [sic]")]],
    ["a split note still missing a bracket", [text("[^a [b "), url("https://a.com"), text(" c]")]],
    ["no brackets", [text("word")]],
    ["an empty note", [text("word [^ ]")]],
    ["an unfinished note", [text("word [^note")]],
    ["a plain bracket after a link", [url("https://a.com"), text(", [e]")]],
    ["a bracket with no opening before it", [text("word "), url("https://a.com"), text(" x]")]],
    ["an opening already closed", [text("[^ ] "), url("https://a.com"), text(" x]")]],
    [
      "a note around something that isn't text",
      [text("[^a"), () => $createTextNode("b").setMode("token"), text("c]")],
    ],
  ])("leaves %s alone", (_, nodes) => {
    const left = take(...nodes)
    expect(left.note).toBeUndefined()
    expect(left.left).not.toContain("*")
  })
})
