import path from "node:path"

import { render, screen } from "@testing-library/react"
import sharp from "sharp"
import { describe, expect, it, vi } from "vitest"

import type { CardBackground } from "@/collections/Users/cardBackground"
import type { MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { CardBack } from "../CardBack"
import { DesignDivider, DesignMark, DesignMarks, DesignPaper } from "../CardLayers"
import {
  CARD_MARKS,
  CARD_PAPERS,
  CARD_TRIMS,
  CARD_WEAR,
  type CardDesign,
  type CardMarkName,
  type CardPaperName,
  type CardTrimName,
  type CardWearName,
  markOf,
  paperOf,
  placeMarks,
} from "../cardLayers"
import { CardMark, CardPaper } from "../CardPaper"
import { CardShell } from "../CardShell"
import { ReaderCard } from "../ReaderCard"

const papers = Object.keys(CARD_PAPERS) as CardPaperName[]
const trims = Object.keys(CARD_TRIMS) as CardTrimName[]
const wears = Object.keys(CARD_WEAR) as CardWearName[]
const marks = Object.keys(CARD_MARKS) as CardMarkName[]
const sizeOf = async (url: string) => {
  const { width, height } = await sharp(path.join(process.cwd(), "public", url)).metadata()
  return { width, height }
}
const pictures = (container: HTMLElement) =>
  [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"))

describe("card art", () => {
  it.each(marks)("%s's picture exists, at the size the card gives it", async (mark) => {
    const { src, width, height } = markOf(mark).image
    expect(await sizeOf(src)).toEqual({ width, height })
  })

  it.each(papers.filter((paper) => paper !== "plastic"))("%s's texture exists", async (paper) => {
    const url = /url\((.+?)\)/.exec(String(paperOf({ paper }).surface.backgroundImage))?.[1]
    expect(url).toBeDefined()
    expect((await sizeOf(url!)).width).toBeGreaterThan(500)
  })
})

describe("small print", () => {
  const light = ([r, g, b]: number[]) => {
    const [x, y, z] = [r!, g!, b!].map((channel) => {
      const c = channel / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!
  }

  // axe can't measure text over a picture.
  it.each(papers.filter((paper) => paper !== "plastic"))("can be read on %s", async (paper) => {
    const { surface, colors } = paperOf({ paper })
    const url = /url\((.+?)\)/.exec(String(surface.backgroundImage))![1]!
    const hex = colors!["--muted-foreground"]!
    const ink = light([1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)))
    const { data } = await sharp(path.join(process.cwd(), "public", url))
      .removeAlpha()
      .resize(140, 140, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const ratios = Array.from({ length: data.length / 3 }, (_, i) => {
      const behind = light([...data.subarray(i * 3, i * 3 + 3)])
      return (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05)
    }).sort((a, b) => a - b)
    // Fine lines, such as a rule or a vein, may be closer to the ink than the paper is.
    expect(ratios[Math.floor(ratios.length * 0.03)]).toBeGreaterThan(4.5)
  })
})

describe("placeMarks", () => {
  const spots = (picked: CardMarkName[]) =>
    placeMarks(picked).map(({ name, spot }) => `${name} ${spot}`)

  it("fills the top, then below, then beside", () => {
    expect(spots(["waxSeal", "courts", "elections"])).toEqual([
      "waxSeal top",
      "courts below",
      "elections beside",
    ])
  })

  it("runs a postmark over the stamp beside it, whatever the order", () => {
    expect(spots(["postmark", "courts", "waxSeal"])).toEqual([
      "courts top",
      "waxSeal below",
      "postmark beside",
    ])
    expect(spots(["postmark"])).toEqual(["postmark top"])
  })

  it("keeps three at most, each once", () => {
    expect(spots(["waxSeal", "waxSeal", "courts", "elections", "newsletter"])).toHaveLength(3)
    expect(placeMarks()).toEqual([])
  })
})

describe("layers", () => {
  it.each(trims)("%s's picture exists, square and big enough to cut its corners", async (trim) => {
    const { width, height } = await sizeOf(CARD_TRIMS[trim].image)
    expect(width).toBe(height)
    expect(width).toBeGreaterThan(160)
  })

  it("punches loose leaf's holes on the left, and on the right of its back", () => {
    const sides = (design: CardDesign) => {
      const { container } = render(
        <>
          <CardShell label="Front" design={design}>
            <DesignDivider design={design} />
          </CardShell>
          <CardBack name="Morgan Reader" achievements={[]} design={design} />
        </>,
      )
      return [...container.querySelectorAll("[data-punched]")].map((edge) =>
        edge.getAttribute("data-punched"),
      )
    }
    expect(sides({ paper: "looseLeaf" })).toEqual(["left", "right"])
    // Its print starts after the margin line, but the row of holes across it doesn't.
    expect(screen.getByRole("region", { name: "Front" })).toHaveClass("pl-(--card-margin)")
    expect(screen.getByRole("region", { name: "Back of your card" })).toHaveClass(
      "pr-(--card-margin)",
    )
    expect(sides({ paper: "cream" })).toEqual([])
  })

  it("has the punched hole's picture", async () => {
    expect(await sizeOf("/cards/loose-leaf-hole.webp")).toEqual({ width: 72, height: 72 })
  })

  it("lays a leather-cornered card on its backing, stripe and all", () => {
    const card = (trim: CardTrimName) =>
      render(
        <CardShell label={trim} design={{ paper: "kraft", trim }}>
          Name
        </CardShell>,
      ).container.querySelector("section")!
    const leather = card("corners")
    expect(leather).toHaveClass("p-2")
    expect(leather).not.toHaveClass("border-t-8")
    const stripe = leather.querySelector("[data-stripe]")
    expect(stripe).toHaveClass("bg-brand", "inset-x-2")
    // Later in the page is on top, so the corners wrap over the stripe.
    expect(stripe?.nextElementSibling).toHaveAttribute("data-trim", "corners")

    const gold = card("gold")
    expect(gold).not.toHaveClass("p-2")
    expect(gold.querySelector("[data-stripe]")).toHaveClass("bg-brand", "inset-x-0")
  })

  it.each(wears)("%s wear has its pictures, wide and tall, each with an edge", async (wear) => {
    for (const shape of ["wide", "tall"]) {
      const picture = await sizeOf(`/cards/wear-${wear}-${shape}.webp`)
      expect(picture.width! > picture.height!).toBe(shape === "wide")
      expect(await sizeOf(`/cards/wear-${wear}-edge-${shape}.webp`)).toEqual(picture)
    }
  })

  it("wears paper and tears its edge, but never plastic, or leather under the paper", () => {
    const card = (design: CardDesign) =>
      render(
        <CardShell label="Card" design={{ wear: "posted", ...design }}>
          Name
        </CardShell>,
      ).container
    const kraft = card({ paper: "kraft" })
    expect(kraft.querySelector("[data-wear=posted]")).toBeInTheDocument()
    expect(kraft.querySelector("[data-edge=posted] > section")).toBeInTheDocument()

    const backed = card({ paper: "kraft", trim: "corners" })
    expect(backed.querySelector("[data-wear=posted]")).toHaveClass("inset-2")
    expect(backed.querySelector("[data-edge]")).not.toBeInTheDocument()

    const plastic = card({ paper: "plastic" })
    expect(plastic.querySelector("[data-wear], [data-edge]")).not.toBeInTheDocument()
  })

  it("darkens foil on light paper only", () => {
    const trim = (paper: CardPaperName) =>
      render(<DesignPaper design={{ paper, trim: "gold" }} />).container.querySelector(
        "[data-trim=gold]",
      )
    expect(trim("cream")).toHaveClass("brightness-[.68]")
    expect(trim("cloth")).not.toHaveClass("brightness-[.68]")
  })

  it("soaks ink into paper and punches it, but not plastic", () => {
    const card = (paper: CardPaperName) =>
      render(
        <CardShell label={paper} design={{ paper }}>
          <DesignDivider design={{ paper }} />
        </CardShell>,
      ).container.querySelector("section")!
    expect(card("kraft").style.getPropertyValue("--ink-grain")).toContain("ink-grain.webp")
    expect(card("kraft").querySelector("[data-divider=punched]")).toBeInTheDocument()
    expect(card("plastic").style.getPropertyValue("--ink-grain")).toBe("")
    expect(card("plastic").querySelector("[data-divider=pressed]")).toBeInTheDocument()
  })

  it.each(["/cards/perforation.webp", "/cards/ink-grain.webp"])("%s exists", async (url) => {
    expect((await sizeOf(url)).width).toBeGreaterThan(200)
  })

  it("leaves the trim off a design without it", () => {
    const { container } = render(<DesignPaper design={{ paper: "cream" }} />)
    expect(container.querySelector("[data-trim]")).not.toBeInTheDocument()
  })

  it("prints ink white on dark paper", () => {
    const ink = (onDark: boolean) =>
      render(<DesignMark name="postmark" onDark={onDark} />).container.querySelector("img")
    expect(ink(true)).toHaveClass("invert")
    expect(ink(false)).toHaveClass("mix-blend-multiply")
  })

  it("shows a phone the first mark only", () => {
    const { container } = render(
      <DesignMarks design={{ paper: "kraft", marks: ["courts", "waxSeal", "postmark"] }} />,
    )
    const [first, ...others] = container.querySelectorAll("img")
    expect(first).not.toHaveClass("max-sm:hidden")
    expect(others[0]).toHaveClass("max-sm:hidden")
    expect(others[1]).toHaveClass("max-md:hidden")
  })
})

const account = (cardBackground: CardBackground | null): AccountSummary => ({
  name: "Ada Reader",
  email: "ada@example.com",
  image: null,
  joinedAt: null,
  role: null,
  settings: { cardBackground },
  choices: { cardBackground: [] },
  managedInAdmin: false,
})
const card = (background: CardBackground | null, design?: CardDesign) =>
  render(
    <ReaderCard
      account={account(background)}
      reading={null}
      achievements={null}
      onVerifyEmail={vi.fn()}
      design={design}
    />,
  ).container

describe("ReaderCard", () => {
  it.each([
    ["postmarked", "kraft", "/cards/postmark.webp"],
    ["gilt", "cloth", "/cards/gold-seal.webp"],
    ["embossed", "cream", "/cards/embossed-seal.webp"],
  ] as const)("makes %s from its layers, and its swatch from the drawing", (name, paper, src) => {
    const container = card(name)
    expect(container.querySelector(`[data-paper=${paper}]`)).toBeInTheDocument()
    expect(pictures(container)).toEqual([src])

    const swatch = render(
      <>
        <CardPaper background={name} />
        <CardMark background={name} />
      </>,
    ).container
    expect(swatch.innerHTML).not.toContain("/cards/")
    expect(swatch.querySelector("svg")).toBeInTheDocument()
  })

  it("keeps a plain background free of a design's art", () => {
    const container = card("graph")
    expect(container.innerHTML).not.toContain("/cards/")
  })

  it("puts the same orange stripe on a design as on a plain card", () => {
    expect(card("plain").querySelector("section")).toHaveClass("border-t-8", "border-t-brand")
    expect(card("gilt").querySelector("[data-stripe]")).toHaveClass("h-2", "bg-brand", "top-0")
  })

  it("shows a design over the background they picked", () => {
    const container = card("gilt", { paper: "plastic", marks: ["barcode"] })
    expect(container.querySelector("[data-paper=plastic]")).toBeInTheDocument()
    expect(pictures(container)).toEqual(["/cards/barcode.svg"])
  })

  it("matches the totals to the foil, on dark paper only", () => {
    const total = (design: CardDesign) => {
      const { container, unmount } = render(
        <ReaderCard
          account={account(null)}
          reading={{ articlesRead: 14, volumesRead: null, daysVisited: 2 } as MyReading}
          achievements={null}
          onVerifyEmail={vi.fn()}
          design={design}
        />,
      )
      const { className } = container.querySelector("dd")!
      unmount()
      return className
    }
    expect(total({ paper: "cloth", trim: "silver" })).toContain(CARD_TRIMS.silver.totals)
    expect(total({ paper: "cream", trim: "silver" })).not.toContain(CARD_TRIMS.silver.totals)
    expect(total({ paper: "cloth" })).not.toContain("text-[")
  })
})

describe("CardBack", () => {
  it("shows a signature, says there's none, or leaves it out", () => {
    const { rerender } = render(<CardBack name="Ada" achievements={[]} signature="M0 0L9 9" />)
    expect(screen.getByRole("img", { name: "Signed by Ada" })).toBeInTheDocument()
    rerender(<CardBack name="Ada" achievements={[]} signature={null} />)
    expect(screen.getByText("Not signed yet")).toBeInTheDocument()
    rerender(<CardBack name="Ada" achievements={[]} />)
    expect(screen.queryByText("Not signed yet")).not.toBeInTheDocument()
    expect(screen.queryByText("Achievements")).not.toBeInTheDocument()
  })

  it("leaves the trim to the front, where nothing covers it", () => {
    const { container } = render(
      <CardBack name="Ada" design={{ paper: "cloth", trim: "gold" }} achievements={[]} />,
    )
    expect(container.querySelector("[data-paper=cloth]")).toBeInTheDocument()
    expect(container.querySelector("[data-trim]")).not.toBeInTheDocument()
  })
})
