import {
  $createInlineBlockNode,
  INSERT_INLINE_BLOCK_COMMAND,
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
  type TextNode,
} from "@payloadcms/richtext-lexical/lexical"
import { LexicalComposerContext } from "@payloadcms/richtext-lexical/lexical/react/LexicalComposerContext"
import type { LexicalTypeaheadMenuPlugin } from "@payloadcms/richtext-lexical/lexical/react/LexicalTypeaheadMenuPlugin"
import { act, render } from "@testing-library/react"
import type { ComponentProps, ComponentType } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { FootnoteShortcutFeatureClient } from "@/blocks/Footnote/shortcutFeature.client"

// Payload's client entry loads its whole editor, stylesheets included. A token reading `[note]`
// stands in for its inline block node.
vi.mock("@payloadcms/richtext-lexical/client", async () => {
  const lexical = await import("@payloadcms/richtext-lexical/lexical")
  return {
    $createInlineBlockNode: (fields: { note: string }) =>
      lexical.$createTextNode(`[${fields.note}]`).setMode("token"),
    $isInlineBlockNode: () => false,
    createClientFeature: (feature: unknown) => feature,
    INSERT_INLINE_BLOCK_COMMAND: lexical.createCommand("INSERT_INLINE_BLOCK_COMMAND"),
  }
})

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
