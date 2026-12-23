import { describe, expect, it } from "vitest"

import { drawInteractiveMapSVG } from "../draw"
import { resolveInlineSvgMap } from "../inlineSvg"

// A 200×100 map: a Democratic district, a Republican one, a toss-up, and an outline with
// no id, which keeps its own attributes.
const DISTRICTS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g transform="scale(1,-1)">
  <path id="A" data-margin="-40" d="M0 0H50V100H0Z"/>
  <path id="B" data-margin="12" d="M50 0H100V100H50Z"/>
  <path id="C" data-margin="0.4" d="M100 0H200V100H100Z"/>
  <path fill="none" stroke="#000" d="M0 0H200V100H0Z"/>
</g></svg>`

describe("drawInteractiveMapSVG", () => {
  const maps = [
    resolveInlineSvgMap({
      title: "2024",
      svg: DISTRICTS,
      dataAttribute: "data-margin",
      scaleType: "divergingRedBlue",
    }),
  ]
  const drawing = { widgetTitle: "Districts", scaleType: "divergingRedBlue" as const, maps }
  const LOGO =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" fill="#171717"><path d="M0 0H100V12H0Z"/></svg>'
  const height = (markup: string) => Number(/viewBox="0 0 680 (\d+)"/.exec(markup)![1])

  it("draws the page's resolved maps with the theme's colors as the light theme's", () => {
    const svg = drawInteractiveMapSVG(drawing)
    expect(svg).not.toContain("var(")
    expect(svg).toContain('fill="#f2efe9"')
  })

  it("adds a footer with the sources on the left and the logo on the right", () => {
    const svg = drawInteractiveMapSVG({
      ...drawing,
      footer: { sources: ["U.S. Census", "MIT Election Lab"], logo: LOGO },
    })
    expect(svg).toContain(
      `<text x="16" y="472.32" font-family="'Libertinus Serif', Georgia, 'Times New Roman', serif" font-size="12.32" fill="#525252" text-anchor="start">Sources: U.S. Census, MIT Election Lab</text>`,
    )
    // 10 units tall and as wide as its viewBox allows, against the right edge.
    expect(svg).toContain(
      '<svg x="580.67" y="463" width="83.33" height="10" viewBox="0 0 100 12" fill="#171717"><path d="M0 0H100V12H0Z"/></svg>',
    )
    expect(height(svg)).toBe(height(drawInteractiveMapSVG(drawing)) + 28)
  })

  it("keeps the logo's own ink, so it reads on a dark picture", () => {
    const svg = drawInteractiveMapSVG({
      ...drawing,
      footer: { logo: LOGO.replace("#171717", "#fafafa") },
    })
    expect(svg).toMatch(
      /<svg x="[^"]+" y="[^"]+" width="83.33" height="10" viewBox="0 0 100 12" fill="#fafafa">/,
    )
    // A logo that names no fill of its own leaves its parts to theirs.
    const plain = drawInteractiveMapSVG({
      ...drawing,
      footer: { logo: LOGO.replace(' fill="#171717"', "") },
    })
    expect(plain).toContain('height="10" viewBox="0 0 100 12"><path')
  })

  it("gives a logo with no sources a row of its own, and skips a logo it can't size", () => {
    const logoOnly = drawInteractiveMapSVG({ ...drawing, footer: { logo: LOGO } })
    expect(logoOnly).toContain('viewBox="0 0 100 12"')
    expect(height(logoOnly)).toBe(height(drawInteractiveMapSVG(drawing)) + 28)

    const unsized = drawInteractiveMapSVG({
      ...drawing,
      footer: { sources: ["Census"], logo: "<svg><path/></svg>" },
    })
    expect(unsized).toContain(">Source: Census</text>")
    expect(unsized).not.toContain("<path/>")
  })

  it("embeds the font faces it's given", () => {
    const face = "@font-face{font-family:Geist;src:url(data:font/woff2;base64,AA==)}"
    expect(drawInteractiveMapSVG({ ...drawing, fontFaces: face })).toContain(
      `<defs><style>${face}</style></defs>`,
    )
  })
})
