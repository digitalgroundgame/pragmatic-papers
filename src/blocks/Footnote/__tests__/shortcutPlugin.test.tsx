import {
  $createInlineBlockNode,
  INSERT_INLINE_BLOCK_COMMAND,
  InlineBlockNode,
} from "@payloadcms/richtext-lexical/client"
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $insertNodes,
  $isTextNode,
  COMMAND_PRIORITY_EDITOR,
  createEditor,
  type LexicalEditor,
  type LexicalNode,
  SKIP_DOM_SELECTION_TAG,
  type TextNode,
} from "@payloadcms/richtext-lexical/lexical"
import { $createAutoLinkNode, AutoLinkNode } from "@payloadcms/richtext-lexical/lexical/link"
import { LexicalComposerContext } from "@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext"
import type { LexicalTypeaheadMenuPlugin } from "@payloadcms/richtext-lexical/lexical/react/LexicalTypeaheadMenuPlugin"
import { act, render } from "@testing-library/react"
import type { ComponentProps, ComponentType } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { FootnoteShortcutFeatureClient } from "@/blocks/Footnote/shortcutFeature.client"

// Payload's client entry loads its whole editor, stylesheets included. Text reading `[note]`,
// which isn't plain text to the editor, stands in for its inline block node.
vi.mock("@payloadcms/richtext-lexical/client", async () => {
  const lexical = await import("@payloadcms/richtext-lexical/lexical")
  const { $isAutoLinkNode } = await import("@payloadcms/richtext-lexical/lexical/link")
  class FakeInlineBlockNode extends lexical.TextNode {
    __fields: Record<string, unknown> = {}
    static override getType() {
      return "inlineBlock"
    }
    static override clone(node: FakeInlineBlockNode) {
      return new FakeInlineBlockNode(node.__text, node.__key)
    }
    override afterCloneFrom(previous: this) {
      super.afterCloneFrom(previous)
      this.__fields = previous.__fields
    }
    getFields() {
      return this.getLatest().__fields
    }
    setFields(fields: Record<string, unknown>) {
      this.getWritable().__fields = fields
    }
  }
  return {
    $createInlineBlockNode: (fields: { note: string }) => {
      const node = new FakeInlineBlockNode(`[${fields.note}]`)
      node.setFields(fields)
      return node
    },
    $isAutoLinkNode,
    $isInlineBlockNode: () => false,
    createClientFeature: (feature: unknown) => feature,
    INSERT_INLINE_BLOCK_COMMAND: lexical.createCommand("INSERT_INLINE_BLOCK_COMMAND"),
    InlineBlockNode: FakeInlineBlockNode,
  }
})

vi.mock("@payloadcms/ui", () => ({ useModal: () => ({ modalState: {} }) }))

type MenuProps = ComponentProps<typeof LexicalTypeaheadMenuPlugin>
const menu = vi.hoisted(() => ({ props: undefined as unknown }))

// Lexical's menu needs a real browser selection to open, so this keeps what it was given.
vi.mock(
  "@payloadcms/richtext-lexical/lexical/react/LexicalTypeaheadMenuPlugin",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    LexicalTypeaheadMenuPlugin: (props: unknown) => {
      menu.props = props
      return null
    },
  }),
)

// `createClientFeature` is mocked to hand back the function it was given.
const feature = FootnoteShortcutFeatureClient as unknown as () => {
  plugins: { Component: ComponentType }[]
}
const Plugin = feature().plugins[0]!.Component

let editor: LexicalEditor
let text: TextNode

/** Puts `value` in the editor, with the caret at its end. */
const type = (value: string) =>
  act(() =>
    editor.update(
      () => {
        text = $createTextNode(value)
        $getRoot().clear().append($createParagraphNode().append(text))
        text.selectEnd()
      },
      { discrete: true },
    ),
  )

const content = () => editor.getEditorState().read(() => $getRoot().getTextContent())

beforeEach(() => {
  editor = createEditor({
    nodes: [AutoLinkNode, InlineBlockNode],
    onError: (error) => {
      throw error
    },
  })
  render(
    <LexicalComposerContext.Provider value={[editor, { getTheme: () => null }]}>
      <Plugin />
    </LexicalComposerContext.Provider>,
  )
})

it("removes the space before a typed [^note]", () => {
  type("a word [^note] after")
  expect(content()).toBe("a word[note] after")
})

it("removes the space before a footnote picked from the [^ menu", async () => {
  type("a word [^no")
  const { onSelectOption } = menu.props as MenuProps
  const option = { source: { id: "1", note: "note" } } as unknown as Parameters<
    MenuProps["onSelectOption"]
  >[0]
  const closeMenu = vi.fn()
  await act(async () => onSelectOption(option, text, closeMenu, "no"))
  expect(content()).toBe("a word[note]")
  expect(closeMenu).toHaveBeenCalled()
})

it("removes the space before a footnote inserted from the / menu or the toolbar", () => {
  // Payload's own handler, which inserts the block at the caret.
  editor.registerCommand(
    INSERT_INLINE_BLOCK_COMMAND,
    (fields) => {
      const node: LexicalNode = $createInlineBlockNode(
        fields as Parameters<typeof $createInlineBlockNode>[0],
      )
      if ($isTextNode(node)) $insertNodes([node])
      return true
    },
    COMMAND_PRIORITY_EDITOR,
  )
  type("a word ")
  act(() =>
    editor.update(
      () => {
        editor.dispatchCommand(INSERT_INLINE_BLOCK_COMMAND, {
          blockType: "footnote",
          note: "note",
        } as never)
      },
      { discrete: true },
    ),
  )
  expect(content()).toBe("a word[note]")
})

it("takes a note whose URL turned into a link while it was typed", () => {
  const url = "https://example.com"
  act(() =>
    editor.update(
      () => {
        $getRoot()
          .clear()
          .append(
            $createParagraphNode().append(
              $createTextNode("a word [^See "),
              $createAutoLinkNode(url).append($createTextNode(url)),
              $createTextNode(", p. 4] after"),
            ),
          )
      },
      { discrete: true },
    ),
  )
  expect(content()).toBe(`a word[See ${url}, p. 4] after`)
})

it("keeps Payload's default fields out of the undo history", () => {
  type("a word [^note]")
  const tags: string[] = []
  editor.registerUpdateListener((update) => {
    tags.push(...update.tags)
  })
  act(() =>
    editor.update(
      () => {
        const node = $getRoot().getLastDescendant() as unknown as InlineBlockNode
        node.setFields({ ...node.getFields(), attributionEnabled: false } as never)
      },
      { discrete: true, tag: SKIP_DOM_SELECTION_TAG },
    ),
  )
  expect(tags).toContain("history-merge")
})
