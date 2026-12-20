/** Whether rich text holds an inline or display math block, so the page loads MathJax. */
export function containsMath(content: unknown): boolean {
  const visit = (node: unknown): boolean => {
    if (!node || typeof node !== "object") return false
    const { type, fields, children } = node as {
      type?: string
      fields?: { blockType?: string }
      children?: unknown
    }
    if (
      (type === "inlineBlock" || type === "block") &&
      (fields?.blockType === "inlineMathBlock" || fields?.blockType === "displayMathBlock")
    ) {
      return true
    }
    return Array.isArray(children) && children.some(visit)
  }
  return visit((content as { root?: unknown } | null)?.root)
}
