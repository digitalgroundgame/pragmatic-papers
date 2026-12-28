import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Postmark, PressedSeal, Seal } from "../cardMarks"

describe("card marks", () => {
  it.each([
    ["Seal", Seal],
    ["PressedSeal", PressedSeal],
    ["Postmark", Postmark],
  ])("%s carries the paper's full name", (_, Mark) => {
    const { container } = render(<Mark />)
    const words = Array.from(container.querySelectorAll("text"), (text) => text.textContent)
    expect(words.join(" ")).toContain("THE PRAGMATIC PAPERS")
  })
})
