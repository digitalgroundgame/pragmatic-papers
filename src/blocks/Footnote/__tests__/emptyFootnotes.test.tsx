import {
  $createInlineBlockNode,
  INSERT_INLINE_BLOCK_COMMAND,
  InlineBlockNode,
} from "@payloadcms/richtext-lexical/client"
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_EDITOR,
  createEditor,
  type LexicalEditor,
  type NodeKey,
  type TextFormatType,
} from "@payloadcms/richtext-lexical/lexical"
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useRemoveEmptyFootnotes } from "@/blocks/Footnote/emptyFootnotes"

// Payload's client entry loads its whole editor. A decorator holding fields stands in for its
// inline block.
vi.mock("@payloadcms/richtext-lexical/client", async () => {
  const { createCommand, DecoratorNode } = await import("@payloadcms/richtext-lexical/lexical")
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
    override isInline() {
      return true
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
    override getTextContent() {
      return "*"
    }
    getFields() {
      return this.getLatest().__fields
    }
    setFields(fields: Record<string, unknown>) {
      this.getWritable().__fields = fields
    }
  }
  return {
    $createInlineBlockNode: (fields: Record<string, unknown>) => {
      const node = new FakeInlineBlockNode()
      node.setFields(fields)
      return node
    },
    $isInlineBlockNode: (node: unknown) => node instanceof FakeInlineBlockNode,
    INSERT_INLINE_BLOCK_COMMAND: createCommand("INSERT_INLINE_BLOCK_COMMAND"),
    InlineBlockNode: FakeInlineBlockNode,
  }
})

const modal = vi.hoisted(() => ({ state: {} as Record<string, { isOpen: boolean }> }))
vi.mock("@payloadcms/ui", () => ({ useModal: () => ({ modalState: modal.state }) }))

let editor: LexicalEditor
let rerender: () => void
let key: NodeKey

const content = () => editor.getEditorState().read(() => $getRoot().getTextContent())

/** Types `before`, then inserts a block there as the `/` menu does. */
const insert = (before: string, fields: Record<string, unknown> = {}, format?: TextFormatType) =>
  act(() => {
    editor.update(
      () => {
        const text = $createTextNode(before)
        if (format) text.toggleFormat(format)
        $getRoot().append($createParagraphNode().append(text))
        text.selectEnd()
      },
      { discrete: true },
    )
    editor.update(
      () => {
        const block = { blockType: "footnote", id: "one", ...fields }
        editor.dispatchCommand(INSERT_INLINE_BLOCK_COMMAND, block as never)
      },
      { discrete: true },
    )
  })

const setForm = async (
  isOpen: boolean,
  slug = "drawer_1_lexical-inlineBlocks-create-editor-one",
) => {
  modal.state = { [slug]: { isOpen } }
  rerender()
  await act(() => vi.runAllTimersAsync())
}

const openAndClose = async (slug?: string) => {
  await setForm(true, slug)
  await setForm(false, slug)
}

beforeEach(() => {
  vi.useFakeTimers()
  modal.state = {}
  editor = createEditor({
    nodes: [InlineBlockNode],
    onError: (error) => {
      throw error
    },
  })
  // Only an editor on a page commits updates that don't ask to be synchronous.
  editor.setRootElement(document.createElement("div"))
  editor.registerCommand(
    INSERT_INLINE_BLOCK_COMMAND,
    (fields) => {
      const node = $createInlineBlockNode(fields as never)
      key = node.getKey()
      $insertNodes([node])
      return true
    },
    COMMAND_PRIORITY_EDITOR,
  )
  rerender = renderHook(() => useRemoveEmptyFootnotes(editor)).rerender
})

afterEach(() => vi.useRealTimers())

it("removes a footnote whose form closes with no note, and gives its space back", async () => {
  insert("a word ")
  expect(content()).toBe("a word*")
  const tags: string[] = []
  editor.registerUpdateListener((update) => void tags.push(...update.tags))

  await openAndClose()

  expect(content()).toBe("a word ")
  expect(tags).toContain("history-merge")
  const caret = editor.getEditorState().read(() => {
    const selection = $getSelection()
    return $isRangeSelection(selection) ? selection.anchor.offset : null
  })
  expect(caret).toBe("a word ".length)
})

it("gives the space back in the format it had", async () => {
  insert("a word ", {}, "bold")
  await openAndClose()
  const last = editor.getEditorState().read(() => {
    const text = $getRoot().getLastDescendant()
    return $isTextNode(text) ? [text.getTextContent(), text.hasFormat("bold")] : null
  })
  expect(last).toEqual(["a word ", true])
})

it("adds no space when none was trimmed", async () => {
  insert("a word")
  await openAndClose()
  expect(content()).toBe("a word")
})

it("waits for the form to close", async () => {
  insert("a word ")
  await setForm(true)
  expect(content()).toBe("a word*")
})

it("adds no space when a saved note is cleared later", async () => {
  insert("a word ")
  const write = (note: string) =>
    act(() =>
      editor.update(
        () => {
          const node = $getNodeByKey<InlineBlockNode>(key)!
          node.setFields({ ...node.getFields(), note } as never)
        },
        { discrete: true },
      ),
    )
  await setForm(true)
  write("a note")
  await setForm(false)
  expect(content()).toBe("a word*")

  await setForm(true)
  write("")
  await setForm(false)
  expect(content()).toBe("a word")
})

it.each([
  ["a note", { note: "a note" }],
  ["a reused footnote", { sourceId: "two" }],
  ["a source link and no note yet", { link: { type: "custom", url: "https://a.com" } }],
  ["another kind of block", { blockType: "inlineMathBlock" }],
])("keeps %s", async (_, fields) => {
  insert("a word", fields)
  await openAndClose()
  expect(content()).toBe("a word*")
})

it.each([
  ["another footnote's form", "drawer_1_lexical-inlineBlocks-create-editor-two"],
  ["a drawer that isn't a block's form", "drawer_1_media-one"],
])("keeps an empty footnote when %s closes", async (_, slug) => {
  insert("a word")
  await openAndClose(slug)
  expect(content()).toBe("a word*")
})
