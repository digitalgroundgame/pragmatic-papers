// @vitest-environment jsdom
import { describe, expect, it } from "vitest"

describe("a .ts unit test that asks for jsdom", () => {
  it("gets a document and the Testing Library setup", () => {
    const button = document.body.appendChild(document.createElement("button"))
    expect(button).toBeInTheDocument()
    expect(window.matchMedia("(min-width: 1px)").matches).toBe(false)
    button.remove()
  })
})
