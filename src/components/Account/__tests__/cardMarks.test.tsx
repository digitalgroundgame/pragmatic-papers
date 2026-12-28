import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Bookplate, Postmark, PressedSeal, Seal, TelegramForm } from "../cardMarks"

describe("card marks", () => {
  it.each([
    ["Seal", Seal],
    ["PressedSeal", PressedSeal],
    ["Postmark", Postmark],
    ["TelegramForm", TelegramForm],
    ["Bookplate", Bookplate],
  ])("%s carries the paper's full name", (_, Mark) => {
    const { container } = render(<Mark />)
    const words = Array.from(container.querySelectorAll("text"), (text) => text.textContent)
    expect(words.join(" ")).toContain("THE PRAGMATIC PAPERS")
  })
})
