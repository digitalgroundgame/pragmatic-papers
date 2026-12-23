import type { BlockJSX } from "payload"

const describe = (props: Record<string, unknown>) =>
  typeof props.description === "string" && props.description ? props.description : undefined

const mathJSX = (): BlockJSX => ({
  doNotTrimChildren: true,
  export: ({ fields }) => ({
    props: fields.description ? { description: fields.description } : {},
    children: String(fields.math ?? ""),
  }),
  import: ({ children, props }) => ({ math: children.trim(), description: describe(props) }),
})

/** `<inlineMathBlock description="…">LaTeX</inlineMathBlock>` inside a sentence. */
export const inlineMathJSX = mathJSX()

/** `<displayMathBlock description="…">LaTeX</displayMathBlock>` on lines of its own. */
export const displayMathJSX = mathJSX()
