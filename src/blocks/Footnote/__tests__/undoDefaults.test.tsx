import { InlineBlockNode } from "@payloadcms/richtext-lexical/client"
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  createEditor,
  type LexicalEditor,
  SKIP_DOM_SELECTION_TAG,
  UNDO_COMMAND,
} from "@payloadcms/richtext-lexical/lexical"
import { LexicalComposerContext } from "@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext"
import { HistoryPlugin } from "@payloadcms/richtext-lexical/lexical/react/LexicalHistoryPlugin"
import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { keepsValues, registerUndoDefaults } from "@/blocks/Footnote/undoDefaults"

// Payload's client entry loads its whole editor, stylesheets included, so this stands in for
// its inline block node: a decorator that holds fields.
vi.mock("@payloadcms/richtext-lexical/client", async () => {
  const { DecoratorNode } = await import("@payloadcms/richtext-lexical/lexical")
  class FakeInlineBlockNode extends DecoratorNode<null> {
    __fields: Record<string, unknown> = {}
    static override getType() {
      return "inlineBlock"
    }
    static override clone(node: FakeInlineBlockNode) {
      return new FakeInlineBlockNode(node.__key)
    }
    override afterCloneFrom(previous: this) {
      super.afterCloneFrom(previous)
      this.__fields = previous.__fields
    }
    override createDOM() {
      return document.createElement("span")
    }
    override updateDOM() {
      return false
    }
    override decorate() {
      return null
    }
    getFields() {
      return this.getLatest().__fields
    }
    setFields(fields: Record<string, unknown>) {
      this.getWritable().__fields = fields
    }
  }
  return { InlineBlockNode: FakeInlineBlockNode }
})

type Fields = Parameters<InlineBlockNode["setFields"]>[0]
const asFields = (fields: Record<string, unknown>) => fields as unknown as Fields

let editor: LexicalEditor
let key: string

const update = (change: () => void, tag?: string) => editor.update(change, { discrete: true, tag })

const write = (fields: Record<string, unknown>, tag?: string) =>
  update(() => $getNodeByKey<InlineBlockNode>(key)!.setFields(asFields(fields)), tag)

/** Undoes once and returns the footnote's note, if there is still a footnote. */
const undo = () => {
  update(() => editor.dispatchCommand(UNDO_COMMAND, undefined))
  return editor.getEditorState().read(() => {
    const node = $getNodeByKey<InlineBlockNode>(key)
    return node ? (node.getFields() as unknown as { note: string }).note : "no footnote"
  })
}

beforeEach(() => {
  editor = createEditor({
    nodes: [InlineBlockNode],
    onError: (error) => {
      throw error
    },
  })
  editor.setRootElement(document.createElement("div"))
  render(
    <LexicalComposerContext.Provider value={[editor, { getTheme: () => null }]}>
      <HistoryPlugin delay={0} />
    </LexicalComposerContext.Provider>,
  )
  registerUndoDefaults(editor)
  update(() => {
    $getRoot().append($createParagraphNode().append($createTextNode("word")))
  })
  update(() => {
    const node = new (InlineBlockNode as unknown as new () => InlineBlockNode)()
    node.setFields(asFields({ blockName: "", note: "First" }))
    key = node.getKey()
    $getRoot().getLastDescendant()!.insertAfter(node)
  })
})

describe("registerUndoDefaults", () => {
  it("undoes the insert in one step after Payload fills in the defaults", () => {
    write({ note: "First", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("no footnote")
  })

  it("keeps a note filled in later as its own step, apart from what was typed before it", () => {
    write({ attributionEnabled: false, note: "" }, SKIP_DOM_SELECTION_TAG)
    update(() => {
      $getRoot().append($createParagraphNode().append($createTextNode("typed")))
    })
    write({ attributionEnabled: false, note: "Filled" }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("")
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toContain("typed")
  })

  it("keeps a note filled in after the article was reopened as its own step", () => {
    write({ note: "", attributionEnabled: false })
    editor.setEditorState(editor.getEditorState().clone())
    registerUndoDefaults(editor)
    update(() => {
      $getRoot().append($createParagraphNode().append($createTextNode("typed")))
    })
    write({ note: "Filled", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("")
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toContain("typed")
  })

  it("merges the defaults again when undo goes back to before they were written", () => {
    update(() => {
      $getRoot().append($createParagraphNode().append($createTextNode("typed")))
    })
    write({ note: "First", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("First")
    write({ note: "First", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("no footnote")
  })

  it("merges the same fields written again after an edit", () => {
    write({ note: "First", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    write({ note: "Edited", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    write({ note: "Edited", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("First")
    write({ note: "First", attributionEnabled: false }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("no footnote")
  })

  it("keeps an edited note as its own step", () => {
    write({ note: "Second" }, SKIP_DOM_SELECTION_TAG)
    expect(undo()).toBe("First")
  })

  it("leaves writes that aren't Payload's as their own step", () => {
    write({ note: "First", attributionEnabled: false })
    expect(undo()).toBe("First")
  })
})

describe("keepsValues", () => {
  it.each([
    [{ note: "a", blockName: "" }, { note: "a", attributionEnabled: false }, true],
    [{ link: { url: "x" } }, { link: { newTab: true, url: "x" } }, true],
    [{ link: { url: "x" } }, { link: { url: "y" } }, false],
    [{ attributionEnabled: false }, { attributionEnabled: true }, false],
    [{ note: "a" }, {}, false],
  ])("%j then %j: %s", (previous, next, expected) => {
    expect(keepsValues(previous, next)).toBe(expected)
  })
})
