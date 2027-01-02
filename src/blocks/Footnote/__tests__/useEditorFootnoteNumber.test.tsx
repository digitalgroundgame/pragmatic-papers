import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  createEditor,
  type LexicalEditor,
} from "@payloadcms/richtext-lexical/lexical"
import { LexicalComposerContext } from "@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useEditorFootnoteNumber } from "../useEditorFootnoteNumber"

// Payload's client entry loads its whole editor. A text node with fields stands in for its
// inline block.
const fieldsOf = vi.hoisted(() => new Map<string, Record<string, unknown>>())
vi.mock("@payloadcms/richtext-lexical/client", () => ({
  $isInlineBlockNode: (node: { getTextContent(): string; getType(): string }) => {
    const fields = node.getType() === "text" ? fieldsOf.get(node.getTextContent()) : undefined
    if (fields) Object.assign(node, { getFields: () => fields })
    return Boolean(fields)
  },
}))

let editor: LexicalEditor

const note = (id: string, text: string, rest: object = {}) =>
  fieldsOf.set(id, { blockType: "footnote", id, note: text, ...rest })

/** Each list of ids is a paragraph. */
const write = (...paragraphs: string[][]) =>
  act(() => {
    editor.update(
      () => {
        $getRoot().clear()
        for (const ids of paragraphs) {
          const paragraph = $createParagraphNode()
          // Unmergeable, so neighbors stay separate nodes.
          for (const id of ids) paragraph.append($createTextNode(id).toggleUnmergeable())
          $getRoot().append(paragraph)
        }
      },
      { discrete: true },
    )
  })

const Number = ({ id }: { id?: string }) => (
  <p data-testid={id ?? "none"}>{String(useEditorFootnoteNumber(id))}</p>
)

const show = (...ids: (string | undefined)[]) =>
  render(
    <LexicalComposerContext.Provider value={[editor, { getTheme: () => null }]}>
      {ids.map((id) => (
        <Number key={id ?? "none"} id={id} />
      ))}
    </LexicalComposerContext.Provider>,
  )

beforeEach(() => {
  fieldsOf.clear()
  editor = createEditor({
    onError: (error) => {
      throw error
    },
  })
})

afterEach(cleanup)

it("numbers footnotes in reading order and follows edits without a save", () => {
  note("a", "First")
  note("b", "Second")
  write(["b"])
  show("a", "b")
  expect(screen.getByTestId("b")).toHaveTextContent("1")
  expect(screen.getByTestId("a")).toHaveTextContent("null")

  write(["a"], ["b"])
  expect(screen.getByTestId("a")).toHaveTextContent("1")
  expect(screen.getByTestId("b")).toHaveTextContent("2")
})

it("gives a reused footnote its source's number, and leaves the editor's fields alone", () => {
  note("a", "First")
  note("b", "Second")
  note("again", "Out of date", { sourceId: "a" })
  write(["a", "b", "again"])
  show("again")

  expect(screen.getByTestId("again")).toHaveTextContent("1")
  expect(fieldsOf.get("again")).toEqual({
    blockType: "footnote",
    id: "again",
    note: "Out of date",
    sourceId: "a",
  })
})

it("has no number without an id, and skips other inline blocks", () => {
  fieldsOf.set("math", { blockType: "inlineMathBlock", id: "math" })
  note("a", "First")
  write(["math", "a"])
  show("a", "math", undefined)

  expect(screen.getByTestId("a")).toHaveTextContent("1")
  expect(screen.getByTestId("math")).toHaveTextContent("null")
  expect(screen.getByTestId("none")).toHaveTextContent("null")
})
