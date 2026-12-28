import { existsSync } from "node:fs"
import path from "node:path"

import { render } from "@testing-library/react"
import sharp from "sharp"
import { describe, expect, it } from "vitest"

import { type CardBackground, SPECIAL_CARDS } from "@/collections/Users/cardBackground"

import { CARD_BACKGROUND_LOOKS } from "../cardBackgrounds"
import { CardMark, CardPaper } from "../CardPaper"

const cards = (Object.keys(SPECIAL_CARDS) as CardBackground[]).flatMap((background) => {
  const art = CARD_BACKGROUND_LOOKS[background].special?.art
  return art ? [{ background, art }] : []
})
const onDisk = (url: string) => path.join(process.cwd(), "public", url)

describe("rendered card art", () => {
  it("covers Postmarked, Gilt and Embossed", () => {
    expect(cards.map(({ background }) => background)).toEqual(
      expect.arrayContaining(["postmarked", "gilt", "embossed"]),
    )
  })

  it.each(cards)(
    "$background's pictures exist, at the size the card gives them",
    async ({ art }) => {
      for (const url of [art.paper, art.frame, art.mark.src]) {
        if (url) expect(existsSync(onDisk(url)), url).toBe(true)
      }
      const { width, height } = await sharp(onDisk(art.mark.src)).metadata()
      expect({ width, height }).toEqual({ width: art.mark.width, height: art.mark.height })
    },
  )

  it.each(cards)("$background shows its pictures on the card only", ({ background, art }) => {
    const card = render(
      <>
        <CardPaper background={background} rendered />
        <CardMark background={background} rendered />
      </>,
    ).container
    expect(card.querySelector("[data-background]")).toHaveStyle({
      backgroundImage: `url(${art.paper})`,
    })
    expect(card.querySelector("img")).toHaveAttribute("src", art.mark.src)
    expect(card.querySelector("svg")).not.toBeInTheDocument()

    const swatch = render(
      <>
        <CardPaper background={background} />
        <CardMark background={background} />
      </>,
    ).container
    expect(swatch.innerHTML).not.toContain("/cards/")
    expect(swatch.querySelector("svg")).toBeInTheDocument()
  })
})
