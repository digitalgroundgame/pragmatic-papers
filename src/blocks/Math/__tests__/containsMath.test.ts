import { describe, expect, it } from "vitest"

import { containsMath } from "../containsMath"

const root = (...children: object[]) => ({ root: { type: "root", children } })
const paragraph = (...children: object[]) => ({ type: "paragraph", children })

describe("containsMath", () => {
  it("finds inline math inside a paragraph", () => {
    const content = root(
      paragraph(
        { type: "text", text: "So " },
        { type: "inlineBlock", fields: { blockType: "inlineMathBlock" } },
      ),
    )
    expect(containsMath(content)).toBe(true)
  })

  it("finds a display math block", () => {
    expect(containsMath(root({ type: "block", fields: { blockType: "displayMathBlock" } }))).toBe(
      true,
    )
  })

  it("ignores other blocks and empty content", () => {
    expect(containsMath(root({ type: "block", fields: { blockType: "banner" } }))).toBe(false)
    expect(containsMath(null)).toBe(false)
    expect(containsMath({})).toBe(false)
  })
})
