import type { BlockJSX } from "payload"

const STYLES = ["info", "warning", "error", "success"] as const
type Style = (typeof STYLES)[number]

const isStyle = (value: unknown): value is Style => STYLES.includes(value as Style)

/** `<banner style="warning">Markdown</banner>` in a help doc's Markdown. */
export const bannerJSX: BlockJSX = {
  // Written without Payload's two-space indent, so Prettier leaves the Markdown inside alone.
  doNotTrimChildren: true,
  export: ({ fields, lexicalToMarkdown }) => ({
    props: { style: fields.style },
    children: lexicalToMarkdown({ editorState: fields.content as Record<string, unknown> }),
  }),
  import: ({ children, markdownToLexical, props }) => ({
    style: isStyle(props.style) ? props.style : "info",
    content: markdownToLexical({ markdown: children.trim() }),
  }),
}
