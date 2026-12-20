import { describe, expect, it } from "vitest"

import {
  logoBox,
  round,
  serif,
  textWidth,
  viewBoxSize,
  wrap,
} from "@/plugins/interactives/picture/svg"

describe("round and serif", () => {
  it("keeps two decimals, and scales a serif size as the page does", () => {
    expect(round(1.23456)).toBe(1.23)
    expect(serif(10)).toBe(11.2)
  })
})

describe("viewBoxSize", () => {
  it("reads the width and height, with commas or spaces", () => {
    expect(viewBoxSize("0 0 120 40")).toEqual({ width: 120, height: 40 })
    expect(viewBoxSize(" 0,0,30,10 ")).toEqual({ width: 30, height: 10 })
  })

  it.each(["", "0 0 0 10", "0 0 -5 10", "a b c d"])("is a square for %j", (viewBox) => {
    expect(viewBoxSize(viewBox)).toEqual({ width: 1, height: 1 })
  })
})

describe("logoBox", () => {
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" fill="#171717"><path d="M0 0h1"/></svg>`

  it("sizes the logo to the height asked for and keeps its parts", () => {
    expect(logoBox(logo, 30)).toEqual({
      viewBox: "0 0 300 100",
      width: 90,
      fill: "#171717",
      inner: `<path d="M0 0h1"/>`,
    })
  })

  it("has no fill when the logo sets none", () => {
    expect(logoBox(`<svg viewBox="0 0 10 10"></svg>`, 10)?.fill).toBeUndefined()
  })

  it.each([
    ["not an svg", "<g></g>"],
    ["unclosed", `<svg viewBox="0 0 1 1">`],
    ["without a viewBox", "<svg><path/></svg>"],
  ])("is nothing for a logo %s", (_, markup) => {
    expect(logoBox(markup, 10)).toBeNull()
  })
})

describe("wrap", () => {
  it("breaks between words at about the width an average character allows", () => {
    // 100 / (10 * 0.6) allows 16 characters, but never fewer than 8.
    expect(wrap("The quick brown fox jumps over the lazy dog", 10, 100)).toEqual([
      "The quick brown",
      "fox jumps over",
      "the lazy dog",
    ])
    expect(wrap("  one   two  ", 10, 10)).toEqual(["one two"])
  })

  it("keeps a word longer than a line whole", () => {
    expect(wrap("supercalifragilistic word", 10, 10)).toEqual(["supercalifragilistic", "word"])
  })
})

describe("textWidth", () => {
  it("guesses from the length and the size", () => {
    expect(textWidth("abcd", 10)).toBeCloseTo(22.4)
  })
})
