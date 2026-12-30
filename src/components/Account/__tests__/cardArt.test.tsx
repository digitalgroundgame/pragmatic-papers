import path from "node:path"

import { render, screen } from "@testing-library/react"
import sharp from "sharp"
import { describe, expect, it, vi } from "vitest"

import type { CardBackground } from "@/collections/Users/cardBackground"
import type { MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { PINS, pinOf } from "../achievementPins"
import { AchievementBadge, AchievementRow } from "../AchievementItem"
import { CardBack } from "../CardBack"
import { CardHolder, DesignDivider, DesignMark, DesignMarks, DesignPaper } from "../CardLayers"
import {
  CARD_CORNERS,
  CARD_FOLDS,
  CARD_INKS,
  CARD_MARKS,
  CARD_PAPERS,
  CARD_PERFORATIONS,
  CARD_TRIMS,
  CARD_WEAR,
  type CardCornersName,
  type CardDesign,
  type CardFoldName,
  type CardMarkName,
  type CardPieceAge,
  type CardPaperName,
  type CardPerforationName,
  type CardTrimName,
  type CardWearName,
  markOf,
  markWidth,
  MOST_MARKS,
  paperOf,
  placeMarks,
} from "../cardDesign"
import { CardMark, CardPaper } from "../CardPaper"
import { CardPhoto } from "../CardPhoto"
import { CardShell } from "../CardShell"
import { ReaderCard } from "../ReaderCard"
import { linePictures, outlinePictures, placeOf, wearPictures } from "../wearPictures"

const papers = Object.keys(CARD_PAPERS) as CardPaperName[]
const trims = Object.keys(CARD_TRIMS) as CardTrimName[]
const corners = Object.keys(CARD_CORNERS) as CardCornersName[]
const perforations = Object.keys(CARD_PERFORATIONS) as CardPerforationName[]
const wears = Object.keys(CARD_WEAR) as CardWearName[]
const marks = Object.keys(CARD_MARKS) as CardMarkName[]
const sizeOf = async (url: string) => {
  const { width, height } = await sharp(path.join(process.cwd(), "public", url)).metadata()
  return { width, height }
}
const alphaOf = (url: string) =>
  sharp(path.join(process.cwd(), "public", url))
    .extractChannel("alpha")
    .raw()
    .toBuffer({ resolveWithObject: true })
/** An ink stamp's picture is a mask. */
const pictures = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>("img, [data-ink]")].map(
    (mark) => mark.getAttribute("src") ?? mark.style.maskImage.replace(/^url\("?|"?\)$/g, ""),
  )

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

describe("postage stamps", () => {
  it.each(marks.filter((mark) => markOf(mark).image.src.includes("/stamp-")))(
    "%s has one row of holes along its bottom, cut through the edge",
    async (mark) => {
      const { data, info } = await alphaOf(markOf(mark).image.src)
      const { width, height } = info
      // Up from the bottom, a column is open, then paper: open again would be a hole inside it.
      for (let x = Math.round(width * 0.12); x < width * 0.88; x++) {
        let switches = 0
        let solid = false
        for (let y = height - 1; y > height * 0.8; y--) {
          const now = data[y * width + x]! > 128
          if (now !== solid) switches++
          solid = now
        }
        expect(switches).toBe(1)
      }
    },
  )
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
    const { surface, colors, theme } = paperOf({ paper })
    const url = /url\((.+?)\)/.exec(String(surface.backgroundImage))![1]!
    const hex = colors!["--muted-foreground"]!
    const ink = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
    // The paper shows through the grain, so it prints a little lighter than its color.
    const grain = await sharp(path.join(process.cwd(), "public/cards/ink-grain-small.webp")).stats()
    const cover = grain.channels[3]!.mean / 255
    const { data } = await sharp(path.join(process.cwd(), "public", url))
      .removeAlpha()
      .resize(140, 140, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true })
    // The lamp (`data-light`) where it's hardest on the print: pale print is under its glow, and
    // dark print is in the shade across from it. Both are a soft light blend.
    const lit = (c: number) =>
      theme === "dark"
        ? c + 0.125 * ((c <= 0.25 ? ((16 * c - 12) * c + 4) * c : Math.sqrt(c)) - c)
        : c - 0.18 * (c - c * c)
    const ratios = Array.from({ length: data.length / 3 }, (_, i) => {
      const under = [...data.subarray(i * 3, i * 3 + 3)].map((channel) => lit(channel / 255) * 255)
      const behind = light(under)
      const print = light(ink.map((channel, at) => channel * cover + under[at]! * (1 - cover)))
      return (Math.max(print, behind) + 0.05) / (Math.min(print, behind) + 0.05)
    }).sort((a, b) => a - b)
    // Fine lines, such as a rule or a vein, may be closer to the ink than the paper is.
    expect(ratios[Math.floor(ratios.length * 0.03)]).toBeGreaterThan(4.5)
  })
})

describe("placeMarks", () => {
  const spots = (picked: CardMarkName[]) =>
    Object.fromEntries(placeMarks(picked).map(({ name, spot }) => [spot, name]))
  const order = (picked: CardMarkName[]) => placeMarks(picked).map(({ name }) => name)

  it("fills the top, then below, then beside", () => {
    expect(spots(["waxSeal", "courts", "elections"])).toEqual({
      top: "waxSeal",
      below: "courts",
      beside: "elections",
    })
  })

  it("runs a postmark over the stamp beside it, whatever the order", () => {
    expect(spots(["postmark", "courts", "waxSeal"])).toEqual({
      top: "courts",
      below: "waxSeal",
      beside: "postmark",
    })
    expect(spots(["postmark"])).toEqual({ top: "postmark" })
    expect(order(["postmark", "courts", "waxSeal"])).toEqual(["courts", "postmark", "waxSeal"])
  })

  it("lays thicker pieces over flatter ones, whatever the order", () => {
    expect(order(["waxSeal", "barcode", "goldSeal"])).toEqual(["goldSeal", "barcode", "waxSeal"])
    expect(order(["bookplate", "wellRead"])).toEqual(["wellRead", "bookplate"])
  })

  it("keeps ink and pressed seals clear of the piece beside them", () => {
    const beside = (picked: CardMarkName[]) =>
      placeMarks(picked).find(({ spot }) => spot === "beside")!.right
    expect(beside(["barcode", "waxSeal", "goldSeal"])).toBeGreaterThan(32 + markWidth("barcode"))
    expect(beside(["goldSeal", "waxSeal", "coffee"])).toBeGreaterThan(32 + markWidth("goldSeal"))
    expect(beside(["elections", "waxSeal", "coffee"])).toBeLessThan(32 + markWidth("elections"))
  })

  it("keeps a wide piece off the totals", () => {
    expect(spots(["bookplate", "barcode"])).toEqual({ top: "bookplate", beside: "barcode" })
    expect(spots(["bookplate", "barcode", "waxSeal"])).toEqual({
      top: "bookplate",
      below: "waxSeal",
      beside: "barcode",
    })
    expect(spots(["courts", "wellRead", "postmark"])).toEqual({
      top: "wellRead",
      below: "courts",
      beside: "postmark",
    })
    expect(spots(["goldSeal", "barcode", "hotOffPress"])).toEqual({
      top: "barcode",
      below: "goldSeal",
      beside: "hotOffPress",
    })
  })

  it("puts a fourth beside the lower one, off the totals", () => {
    expect(spots(["waxSeal", "courts", "elections", "coffee"])).toEqual({
      top: "waxSeal",
      below: "courts",
      beside: "elections",
      low: "coffee",
    })
    // The postmark takes the place beside the top one, so the third goes low.
    expect(spots(["courts", "postmark", "waxSeal", "coffee"])).toEqual({
      top: "courts",
      below: "waxSeal",
      beside: "postmark",
      low: "coffee",
    })
    // A wide one trades with a narrow one, up where the room is.
    expect(spots(["courts", "waxSeal", "coffee", "barcode"])).toEqual({
      top: "courts",
      below: "waxSeal",
      beside: "barcode",
      low: "coffee",
    })
    const low = placeMarks(["waxSeal", "goldSeal", "elections", "coffee"]).find(
      ({ spot }) => spot === "low",
    )!
    expect(low.right).toBe(32 + markWidth("goldSeal") + 8)
  })

  it(`keeps ${MOST_MARKS} at most, each once`, () => {
    const many: CardMarkName[] = [
      "waxSeal",
      "waxSeal",
      "courts",
      "elections",
      "newsletter",
      "coffee",
    ]
    expect(order(many).sort()).toEqual(["courts", "elections", "newsletter", "waxSeal"])
    expect(placeMarks()).toEqual([])
  })
})

describe("layers", () => {
  it.each(trims)("%s's picture exists, square and big enough to cut its corners", async (trim) => {
    const { width, height } = await sizeOf(CARD_TRIMS[trim].image)
    expect(width).toBe(height)
    expect(width).toBeGreaterThan(160)
  })

  it.each(["gold", "silver", "copper"] as const)(
    "%s foil runs the length of a card before its chips repeat",
    async (trim) => {
      // The card is 768px wide, less a 40px corner at each end, at two image pixels to one.
      expect((await sizeOf(CARD_TRIMS[trim].image)).width - 160).toBeGreaterThanOrEqual(1376)
    },
  )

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

  it("keeps loose leaf's holes open through its wear", () => {
    const { container } = render(<DesignPaper design={{ paper: "looseLeaf" }} />)
    expect(container.querySelector("[data-holes]")).toHaveClass("z-6")
  })

  it("has the punched hole's picture", async () => {
    expect(await sizeOf("/cards/loose-leaf-hole.webp")).toEqual({ width: 72, height: 72 })
  })

  it.each(corners)("%s corners have their picture", async (name) => {
    expect(await sizeOf(CARD_CORNERS[name].image)).toEqual({ width: 512, height: 512 })
    expect(await sizeOf(CARD_CORNERS[name].backing)).toEqual({ width: 256, height: 256 })
  })

  it.each<Partial<CardDesign>>([
    {},
    { wear: ["corner"] },
    { corners: "leather" },
    { paper: "looseLeaf" },
    { paper: "looseLeaf", corners: "leather" },
  ])("has its turn button in the same place on both sides, whatever is on it: %o", (design) => {
    const spot = (back: boolean) =>
      render(
        <CardShell label="Card" design={{ paper: "kraft", ...design }} back={back} turn="Turn">
          Name
        </CardShell>,
      ).container.querySelector("[data-turn]")!.className
    expect(spot(true)).toBe(spot(false))
    expect(spot(false)).toContain("right-3 bottom-3")
  })

  it("holds a card in one leather that stays put as it turns over", () => {
    const { container } = render(
      <CardHolder design={{ paper: "kraft", trim: "gold", corners: "leather" }}>
        <p>Card</p>
      </CardHolder>,
    )
    const [backing, card, held, ...rest] = container.firstElementChild!.children
    expect(rest).toHaveLength(0)
    // Behind the card and past it, then the card, then the corners over all of it.
    expect(backing).toHaveAttribute("data-backing", "leather")
    expect(backing).toHaveClass("absolute", "-inset-2")
    expect(card).toHaveTextContent("Card")
    expect(held).toHaveAttribute("data-corners", "leather")
    expect(held).toHaveClass("absolute", "-inset-2", "z-1", "pointer-events-none")

    const loose = render(<CardHolder design={{ paper: "kraft" }}>Card</CardHolder>).container
    expect(loose.querySelector("[data-backing], [data-corners]")).not.toBeInTheDocument()
  })

  it.each(wears)("%s wear has its pictures, wide and tall", async (wear) => {
    const urls = (drawings: { wide: string; tall: string }[]) =>
      drawings.flatMap(({ wide, tall }) => [wide, tall].map((url) => url.slice(4, -1)))
    const design: CardDesign = { paper: "kraft", wear: [wear] }
    const drawn = await Promise.all(urls(wearPictures(design, [wear])).map(sizeOf))
    expect(drawn.length).toBeGreaterThan(0)
    if ("outline" in CARD_WEAR[wear]) {
      const cut = await Promise.all(urls(outlinePictures(design, [wear])).map(sizeOf))
      expect(cut).toEqual(drawn)
    }
  })

  const worn = (design: Omit<CardDesign, "wear">, wear: CardWearName[], back?: boolean) => {
    const { container } = render(
      <CardShell label="Card" design={{ ...design, wear }} back={back}>
        Reader
      </CardShell>,
    )
    return {
      wear: container.querySelector<HTMLElement>("[data-wear]"),
      edge: container.querySelector<HTMLElement>("[data-edge]"),
    }
  }

  it("stacks any wear, stains under damage, and cuts the card to every outline", () => {
    const { wear, edge } = worn({ paper: "kraft" }, ["coffee", "creases", "scuffs", "corner"])
    expect(wear).toHaveAttribute("data-wear", "corner scuffs creases coffee")
    expect(wear!.style.getPropertyValue("--wear-wide")).toBe(
      ["corner", "scuffs", "creases", "coffee"]
        .map((name) => `url(/cards/wear-${name}${name === "coffee" ? "" : "-wide"}.webp)`)
        .join(", "),
    )
    expect(edge).toHaveAttribute("data-edge", "corner scuffs")
    expect(edge).toHaveClass("mask-intersect")
    expect(edge!.style.getPropertyValue("--wear-tall")).toBe(
      "url(/cards/wear-corner-edge-tall.webp), url(/cards/wear-scuffs-edge-tall.webp)",
    )
  })

  it("leaves the outline whole for creases and stains", () => {
    const { wear, edge } = worn({ paper: "cream" }, ["creases", "water"])
    expect(wear).toBeInTheDocument()
    expect(edge).not.toBeInTheDocument()
  })

  it("wears paper inside its corners without tearing it, and never plastic", () => {
    const backed = worn({ paper: "kraft", corners: "leather" }, ["corner", "tears", "folds"])
    expect(backed.wear).toHaveAttribute("data-wear", "folds")
    expect(backed.edge).not.toBeInTheDocument()

    const plastic = worn({ paper: "plastic" }, ["corner", "folds"])
    expect(plastic.wear).not.toBeInTheDocument()
    expect(plastic.edge).not.toBeInTheDocument()
  })

  it("tears the back on the other side, where the same corner is", () => {
    const front = worn({ paper: "kraft" }, ["corner"])
    const back = worn({ paper: "kraft" }, ["corner"], true)
    for (const part of ["wear", "edge"] as const) {
      expect(front[part]).not.toHaveClass("-scale-x-100")
      expect(back[part]).toHaveClass("-scale-x-100")
    }
    // Turned round again, so the writing isn't backwards.
    expect(back.edge!.firstElementChild).toHaveClass("-scale-x-100")
  })

  it("lights the paper but nothing on it, and less where the print is pale", () => {
    const light = (paper: CardPaperName) =>
      render(<DesignPaper design={{ paper }} />).container.querySelector("[data-light]")!
    expect(light("cream")).toHaveClass("[--glow:#fff9]")
    expect(light("cloth")).toHaveClass("[--glow:#fff4]")
    expect(light("cream").nextElementSibling).toHaveAttribute("data-stripe")
  })

  it("darkens foil on light paper only", () => {
    const trim = (paper: CardPaperName) =>
      render(<DesignPaper design={{ paper, trim: "gold" }} />).container.querySelector<HTMLElement>(
        "[data-trim=gold]",
      )!.style.filter
    expect(trim("cream")).toBe("brightness(0.68) saturate(1.7)")
    expect(trim("cloth")).toBeFalsy()
  })

  it("soaks ink into paper and punches it, but not plastic", () => {
    const card = (paper: CardPaperName) =>
      render(
        <CardShell label={paper} design={{ paper }}>
          <DesignDivider design={{ paper, perforation: "pinholes" }} />
        </CardShell>,
      ).container.querySelector("section")!
    expect(card("kraft").style.getPropertyValue("--ink-grain")).toContain("ink-grain.webp")
    expect(card("kraft").querySelector("[data-divider=punched]")).toBeInTheDocument()
    expect(card("plastic").style.getPropertyValue("--ink-grain")).toBe("")
    expect(card("plastic").querySelector("[data-divider=pressed]")).toBeInTheDocument()
  })

  it.each(["/cards/ink-grain.webp", "/cards/ink-grain-small.webp"])("%s exists", async (url) => {
    expect((await sizeOf(url)).width).toBeGreaterThan(200)
  })

  it.each(perforations)("%s repeats at the size the card gives it", async (perforation) => {
    expect(await sizeOf(`/cards/perforation-${perforation}.webp`)).toEqual({
      width: 288,
      height: 28,
    })
  })

  const divider = (design: CardDesign) =>
    render(<DesignDivider design={design} />).container.querySelector("[data-divider]")!

  it("punches the perforation a design picks, or none", () => {
    expect(divider({ paper: "kraft", wear: ["folds"] })).not.toBeInTheDocument()
    expect(divider({ paper: "plastic" })).not.toBeInTheDocument()
    const slits = divider({ paper: "kraft", perforation: "slits" }).querySelector<HTMLElement>(
      "[data-perforation]",
    )!
    expect(slits.style.backgroundImage).toContain("/cards/perforation-slits.webp")
    expect(divider({ paper: "plastic", perforation: "slits" })).toHaveAttribute(
      "data-divider",
      "pressed",
    )
  })

  it("wears along the holes, which stay open over all of it", async () => {
    const line = divider({
      paper: "kraft",
      perforation: "wide",
      wear: ["coffee", "dirt", "tears", "folds"],
    })
    const strip = line.querySelector<HTMLElement>("[data-worn]")!
    expect(strip).toHaveAttribute("data-worn", "tears folds dirt")
    expect(strip.nextElementSibling).toHaveAttribute("data-perforation")
    // Above the wear on the rest of the card, and under the seals.
    expect(line).toHaveClass("z-6")
    expect(
      divider({ paper: "kraft", perforation: "wide", wear: ["coffee"] }).firstElementChild,
    ).toHaveAttribute("data-perforation")
    // Corners hold the paper's edge, so it can't split from there.
    const backed = divider({
      paper: "kraft",
      perforation: "wide",
      corners: "leather",
      wear: ["tears", "folds"],
    })
    expect(backed.querySelector("[data-worn]")).toHaveAttribute("data-worn", "folds")
  })

  it.each(wears.filter((wear) => "perforation" in CARD_WEAR[wear]))(
    "%s has its pictures of a worn perforation",
    async (wear) => {
      const [wide, tall] = await Promise.all(
        ["wide", "tall"].map((shape) => sizeOf(`/cards/perforation-worn-${wear}-${shape}.webp`)),
      )
      expect(wide!.width).toBeGreaterThan(tall!.width!)
      expect(wide!.height).toBe(tall!.height)
    },
  )

  it("leaves the trim off a design without it", () => {
    const { container } = render(<DesignPaper design={{ paper: "cream" }} />)
    expect(container.querySelector("[data-trim]")).not.toBeInTheDocument()
  })

  it.each<[string, CardMarkName[], CardMarkName[]]>([
    [
      "stickers and labels worn, and wax clean",
      ["coffee", "waxSeal", "bookplate"],
      ["coffee", "bookplate"],
    ],
    ["foil and ink worn", ["goldSeal", "lateEdition"], ["goldSeal", "lateEdition"]],
    ["postage worn, and its postmark", ["elections", "postmark"], ["elections", "postmark"]],
    ["a postmark worn with its sticker", ["coffee", "postmark"], ["coffee", "postmark"]],
    ["a postmark clean on wax", ["waxSeal", "postmark"], []],
  ])("keeps %s", (_, picked, under) => {
    const { container } = render(
      <CardShell label="Card" design={{ paper: "kraft", marks: picked, wear: ["folds"] }}>
        <DesignMarks design={{ paper: "kraft", marks: picked }} />
      </CardShell>,
    )
    expect(container.querySelector("[data-wear]")).toHaveClass("z-5", "pointer-events-none")
    for (const name of picked) {
      const mark = container.querySelector(`[data-mark=${name}]`)
      expect(mark).toHaveClass(under.includes(name) ? "z-1" : "z-10")
    }
  })

  it("keeps seals clear of a perforated line, and lets it run under the rest", () => {
    const classes = (names: CardMarkName[], perforation?: CardPerforationName) => {
      const { container } = render(
        <DesignMarks design={{ paper: "kraft", marks: names, perforation }} />,
      )
      return names.map((name) => container.querySelector(`[data-mark=${name}]`)!.className)
    }
    const [wax, foil] = classes(["waxNavy", "silverSeal"], "slits")
    expect(wax).toContain("-bottom-17")
    expect(foil).toContain("bottom-2")
    expect(foil).not.toContain("top-54")
    const [first, second] = classes(["waxNavy", "silverSeal"])
    expect(first).toContain("-bottom-12")
    expect(second).toContain("top-54")
    const [stamp, sticker] = classes(["courts", "coffee"], "slits")
    expect(stamp).toContain("-bottom-12")
    expect(sticker).toContain("top-54")
  })

  it("puts the perforated line under a piece stuck over it, and the card's wear over both", () => {
    const { container } = render(
      <DesignMarks design={{ paper: "kraft", marks: ["elections", "waxSeal", "courts"] }} />,
    )
    const depth = (name: CardMarkName) => container.querySelector(`[data-mark=${name}]`)
    expect(depth("elections")).toHaveClass("z-1")
    expect(depth("courts")).toHaveClass("z-1")
    expect(depth("waxSeal")).toHaveClass("z-10")

    const line = (stuck: CardMarkName[]) => {
      const view = render(
        <DesignDivider design={{ paper: "kraft", perforation: "pinholes", marks: stuck }} />,
      ).container
      const { style } = view.querySelector<HTMLElement>("[data-divider=punched]")!
      const gap = (name: string) => parseFloat(style.getPropertyValue(name))
      return {
        under: view.querySelector("[data-divider=under]"),
        phone: gap("--to") - gap("--from"),
        wide: gap("--wide-to") - gap("--wide-from"),
      }
    }
    // The first piece is over it on a phone, at half size, and the second on a wider card.
    const both = line(["elections", "courts"])
    expect(both.under).toHaveClass("z-0")
    // Its part of the line is only the gap, or the dirt along the rest would show twice.
    expect(both.under).toHaveStyle({ "--from": "16px", "--wide-from": "24px" })
    expect(both.under!.className).toContain("to_left,#0000_var(--from),#000_0,#000_var(--to)")
    expect(both.phone).toBe(markWidth("elections") / 2 + 16)
    expect(both.wide).toBe(markWidth("courts") + 16)
    expect(line(["elections"]).wide).toBe(0)
    expect(line(["hotOffPress", "courts"]).phone).toBe(0)
    // Ink and wax aren't stuck: holes go through ink, and wax is over everything.
    expect(line(["hotOffPress", "waxSeal"]).under).toBeNull()
  })

  it("prints a stamp in its own ink, or the one picked, the same on any paper", () => {
    const stamp = (paper: CardPaperName, inks?: CardDesign["inks"]) =>
      render(
        <DesignMarks design={{ paper, marks: ["firstComment"], inks }} />,
      ).container.querySelector<HTMLElement>("[data-mark=firstComment]")!
    expect(stamp("cream")).toHaveStyle({ backgroundColor: CARD_INKS.red.color })
    expect(stamp("cloth")).toHaveStyle({ backgroundColor: CARD_INKS.red.color })
    expect(stamp("cream", { firstComment: "purple" })).toHaveStyle({
      backgroundColor: CARD_INKS.purple.color,
    })
    expect(stamp("cream").style.maskImage).toContain("/cards/ink-first-comment.webp")
  })

  it("ages a sticker by its own age, not the card's", () => {
    const wear = (design: CardDesign, mark: CardMarkName) =>
      [
        ...render(<DesignMarks design={design} />)
          .container.querySelector(`[data-mark=${mark}]`)!
          .querySelectorAll<HTMLElement>("[data-piece-wear]"),
      ].map((layer) => layer.dataset.pieceWear)
    const creased: CardDesign = { paper: "kraft", marks: ["coffee", "courts"], wear: ["folds"] }
    expect(wear({ ...creased, ages: { coffee: "new" } }, "coffee")).toEqual([])
    expect(wear({ ...creased, ages: { coffee: "new" } }, "courts")).toEqual([
      "flaked",
      "rubbed",
      "bend",
    ])
    const old = wear({ ...creased, ages: { coffee: "old" } }, "coffee")
    expect(old).toEqual(expect.arrayContaining(["flaked", "stains", "grime"]))
    expect(old.filter((layer) => layer === "bend")).toHaveLength(1)
  })

  it("rips part of a sticker off, and shows its paper where the print came away", () => {
    const { container } = render(<DesignMark name="barcode" age="ripped" />)
    const paper = container.querySelector<HTMLElement>("[data-piece-wear=ripped]")!
    const left = paper.closest<HTMLElement>("[style*=ripped-edge]")!
    // The paper's edge has to lie on the tear's.
    expect(paper.style.backgroundSize).toBe(left.style.maskSize)
    expect(paper.style.backgroundPosition).toBe(left.style.maskPosition)
    expect(left.querySelector("img")).toHaveAttribute("src", "/cards/label-barcode.webp")
    // What's left of the print is as worn as an old piece's.
    const dirt = container.querySelector("[data-piece-wear=stains]")!
    // The paper under the print is clean, so it lies over the dirt.
    expect(dirt.compareDocumentPosition(paper)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    // A shadow outside the tear's mask would run around the paper that's left, and lift it.
    expect(left.querySelector("[class*=drop-shadow]")).toBeInTheDocument()
    expect(left.closest("[class*=drop-shadow]")).toBeNull()
    // Cut apart, the picture's pale edge shows around the dirt and glows.
    expect(dirt.closest("[style*=label-barcode]")).toContainElement(left.querySelector("img"))
  })

  it.each([
    "bends",
    "flaked",
    "crack",
    "stains",
    "grime",
    "rubbed",
    "ripped",
    "ripped-edge",
    "ripped-back",
    "ripped-edge-back",
  ])("has the picture of a piece's %s", async (name) => {
    expect((await sizeOf(`/cards/piece-${name}.webp`)).width).toBeGreaterThan(300)
  })

  it("bends and tears no two stamps, stickers or labels alike", () => {
    const stuck = marks.filter((mark) => markOf(mark).kind === "stuck")
    const looks = (age: CardPieceAge, wear: string) =>
      stuck.map((mark) => {
        const { container } = render(<DesignMark name={mark} age={age} />)
        const { style } = container.querySelector<HTMLElement>(`[data-piece-wear=${wear}]`)!
        return [style.backgroundImage, style.backgroundPosition, style.height].join(" ")
      })
    expect(new Set(looks("used", "bend")).size).toBe(stuck.length)
    expect(new Set(looks("ripped", "ripped")).size).toBe(stuck.length)
  })

  it("gives every piece that ages a corner that bends", () => {
    for (const mark of marks)
      if (markOf(mark).kind === "stuck") expect(markOf(mark).bend, mark).toBeDefined()
  })

  it("inks stamps only, never a seal or a sticker", () => {
    const { container } = render(
      <DesignMarks design={{ paper: "cream", marks: ["waxSeal"], inks: { waxSeal: "red" } }} />,
    )
    expect(container.querySelector("[data-ink]")).not.toBeInTheDocument()
    expect(pictures(container)).toEqual(["/cards/wax-seal.webp"])
  })

  it("shows a phone the first mark only", () => {
    const { container } = render(
      <DesignMarks design={{ paper: "kraft", marks: ["courts", "waxSeal", "postmark"] }} />,
    )
    const mark = (file: string) => container.querySelector(`[data-mark=${file}]`)
    expect(mark("courts")!.className).not.toMatch(/max-(sm|md):hidden/)
    expect(mark("waxSeal")).toHaveClass("max-sm:hidden")
    expect(mark("postmark")).toHaveClass("max-md:hidden")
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

  it.each([
    ["with achievements", "ada@example.com", 2],
    ["with none yet", "ada@example.com", 0],
    ["with no email", null, 1],
  ])("prints every word and the logo into the paper, %s", (_, email, count) => {
    const { container } = render(
      <ReaderCard
        account={{ ...account(null), email, joinedAt: "2026-10-18T00:00:00.000Z" }}
        reading={{ articlesRead: 14, volumesRead: 1, daysVisited: 2 } as MyReading}
        achievements={{
          achievements: Array.from({ length: count }, (_item, at) => ({
            key: `held-${at}`,
            starter: null,
            badge: null,
            label: `Held ${at}`,
            description: "What it was for.",
            earnedAt: "2026-10-18T00:00:00.000Z",
          })),
        }}
        onVerifyEmail={vi.fn()}
        design={{ paper: "kraft" }}
        signature={null}
      />,
    )
    const inked = "[class*='mask-image:var(--ink-grain']"
    const words = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
    const missed: string[] = []
    while (words.nextNode()) {
      const { parentElement: around, textContent } = words.currentNode
      // The avatar is a picture stuck on, and the signature is written by hand.
      if (around!.closest("[data-slot=avatar], .font-serif.text-lg") || around!.closest(inked)) {
        continue
      }
      missed.push(textContent!)
    }
    expect(missed).toEqual([])
    const logos = container.querySelectorAll("svg[viewBox='0 0 100 12']")
    expect(logos).toHaveLength(2)
    for (const logo of logos) expect(logo.matches(inked)).toBe(true)
  })

  it("puts the same orange stripe on a design as on a plain card", () => {
    expect(card("plain").querySelector("section")).toHaveClass("border-t-8", "border-t-brand")
    expect(card("gilt").querySelector("[data-stripe]")).toHaveClass("h-2", "bg-brand", "top-0")
  })

  it("shows a design over the background they picked", () => {
    const container = card("gilt", { paper: "plastic", marks: ["barcode"] })
    expect(container.querySelector("[data-paper=plastic]")).toBeInTheDocument()
    expect(pictures(container)).toEqual(["/cards/label-barcode.webp"])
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
      const { color } = container.querySelector("dd")!.style
      unmount()
      return color
    }
    expect(total({ paper: "cloth", trim: "silver" })).toBe("rgb(223, 229, 234)")
    expect(total({ paper: "cream", trim: "silver" })).toBe("")
    expect(total({ paper: "cloth" })).toBe("")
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

  it("wears the box that's signed, and leaves the signature over the wear", () => {
    render(
      <CardBack
        name="Ada"
        design={{ paper: "kraft", wear: ["folds"] }}
        achievements={[]}
        signature="M0 0L9 9"
      />,
    )
    const signed = screen.getByRole("img", { name: "Signed by Ada" })
    expect(signed).toHaveClass("z-6")
    expect(signed.parentElement).not.toHaveClass("z-6")
  })

  it("keeps stains under the plastic that's signed, and the rest of the wear over it", () => {
    const wear: CardWearName[] = ["water", "coffee", "dirt", "folds"]
    const design: CardDesign = { paper: "kraft", wear }
    const { container } = render(
      <CardBack name="Ada" design={design} achievements={[]} signature={null} />,
    )
    expect(container.querySelector("[data-panel]")).toHaveClass("z-4")
    expect(container.querySelector("[data-wear='dirt coffee water']")).toHaveClass("z-3")
    expect(container.querySelector("[data-wear='folds']")).toHaveClass("z-5")

    // Nothing on the front is plastic, so its wear is one layer.
    const front = render(
      <CardShell label="Card" design={design}>
        Ada
      </CardShell>,
    ).container
    expect(front.querySelectorAll("[data-wear]")).toHaveLength(1)
  })

  it("wears the small print, and leaves the pins on it over the wear", () => {
    const { container } = render(
      <CardBack
        name="Ada"
        design={{ paper: "kraft", wear: ["folds"] }}
        achievements={[
          {
            key: "a",
            label: "Email verified",
            description: "Your sign-in provider verified it.",
            starter: "verified",
            badge: null,
            earnedAt: null,
          },
        ]}
        signature={null}
      />,
    )
    for (const words of ["Email verified", /^Your sign-in/, "Achievements", "Not signed yet"])
      expect(screen.getByText(words).closest(".z-6")).toBeNull()
    expect(container.querySelector("img[src*=pin-]")).toHaveClass("z-6")
    // A mask on the list would hold its pins on the words' level, under the wear.
    expect(screen.getByRole("group", { name: "Achievements" }).className).not.toContain("mask")
  })

  it("leaves the trim to the front, where nothing covers it", () => {
    const { container } = render(
      <CardBack name="Ada" design={{ paper: "cloth", trim: "gold" }} achievements={[]} />,
    )
    expect(container.querySelector("[data-paper=cloth]")).toBeInTheDocument()
    expect(container.querySelector("[data-trim]")).not.toBeInTheDocument()
  })
})

describe("the magnetic strip", () => {
  const strip = (design: CardDesign) =>
    render(
      <CardBack name="Morgan Reader" achievements={[]} design={design} />,
    ).container.querySelector<HTMLElement>("[data-strip]")!

  it("lies over the paper's wear, with dents and scratches of its own", () => {
    const worn = strip({ paper: "kraft", wear: ["coffee", "dirt", "folds", "scuffs", "tears"] })
    expect(worn).toHaveClass("z-6")
    expect(worn).toHaveAttribute("data-strip", "scuffs folds")
    // Turned round, so a dent meets the fold it's from.
    expect(worn.firstElementChild).toHaveClass("-scale-x-100")
  })

  it("is smooth on a new card, a stained one and plastic", () => {
    for (const design of [
      { paper: "kraft" },
      { paper: "kraft", wear: ["coffee"] },
      { paper: "plastic", wear: ["folds"] },
    ] satisfies CardDesign[])
      expect(strip(design)).toBeEmptyDOMElement()
  })

  it.each(wears.filter((wear) => "strip" in CARD_WEAR[wear]))(
    "%s has its picture",
    async (wear) => {
      expect(await sizeOf(`/cards/strip-worn-${wear}.webp`)).toEqual({ width: 1536, height: 128 })
    },
  )
})

describe("pins and photo", () => {
  it.each(PINS)("the %s pin has its picture", async (pin) => {
    expect(await sizeOf(`/cards/pin-${pin}.webp`)).toEqual({ width: 132, height: 132 })
  })

  it("pins the rosette for an achievement that editors added", () => {
    expect(pinOf("early-member")).toBe("medal")
    expect(pinOf(null)).toBe("award")
    expect(pinOf("toString")).toBe("award")
  })

  it("pins an achievement over the wear, and names it in words", () => {
    const { container } = render(
      <AchievementBadge
        achievement={{
          key: "a",
          label: "Email verified",
          description: "",
          starter: "verified",
          badge: null,
          earnedAt: null,
        }}
      />,
    )
    expect(pictures(container)).toEqual(["/cards/pin-mail.webp"])
    expect(container.querySelector("img")).toHaveClass("z-6")
    expect(screen.getByText("Email verified")).toBeInTheDocument()
    // A touch smaller on a phone, where the card is narrow.
    expect(container.querySelector("img")).toHaveClass("size-9", "sm:size-11")
    expect(container.querySelector("img")).not.toHaveClass("size-11")
    expect(screen.getByRole("listitem")).toHaveClass("text-[0.8rem]", "sm:text-sm")
  })

  it("keeps achievements to one row on a phone: pins alone past two, and a count past five", () => {
    const row = (count: number) => {
      const { container, unmount } = render(
        <AchievementRow
          achievements={Array.from({ length: count }, (_, at) => ({
            key: `${at}`,
            label: `Achievement ${at}`,
            description: "",
            starter: null,
            badge: null,
            earnedAt: null,
          }))}
        />,
      )
      // Screen readers get every name, whatever a phone has room for.
      expect(screen.getAllByText(/^Achievement \d$/)).toHaveLength(count)
      const items = [...container.querySelectorAll("li:not([aria-hidden])")]
      const shown = {
        pins: items.filter((item) => !item.classList.contains("max-sm:sr-only")).length,
        names: items.filter((item) => !item.lastElementChild!.classList.contains("max-sm:sr-only"))
          .length,
        more: screen.queryByText(/^\+/)?.textContent,
      }
      unmount()
      return shown
    }
    expect(row(2)).toEqual({ pins: 2, names: 2, more: undefined })
    expect(row(3)).toEqual({ pins: 3, names: 0, more: undefined })
    expect(row(5)).toEqual({ pins: 5, names: 0, more: undefined })
    expect(row(6)).toEqual({ pins: 4, names: 0, more: "+2" })
    expect(row(7)).toEqual({ pins: 4, names: 0, more: "+3" })
  })

  it("glues a print to paper, prints on plastic, and leaves a plain card's photo round", () => {
    const photo = (design?: CardDesign) =>
      render(
        <CardPhoto name="Morgan Reader" image={null} design={design} />,
      ).container.querySelector("[data-photo]")
    expect(photo({ paper: "kraft" })).toHaveAttribute("data-photo", "glued")
    // Over the wear, so no stain changes its colors.
    expect(photo({ paper: "kraft" })).toHaveClass("z-6", "-rotate-2")
    expect(photo({ paper: "plastic" })).toHaveAttribute("data-photo", "printed")
    expect(photo({ paper: "plastic" })).not.toHaveClass("-rotate-2")
    expect(photo()).not.toBeInTheDocument()
    expect(screen.getAllByText("MR")).toHaveLength(5)
  })

  it("keeps the back's logo in place when its corner is torn off", () => {
    const logo = (wear: CardDesign["wear"]) =>
      render(
        <CardBack name="Ada" achievements={[]} design={{ paper: "kraft", wear }} />,
      ).container.querySelector("section svg:last-of-type")!.outerHTML
    expect(logo(["corner"])).toBe(logo([]))
  })
})

describe("a card's one height", () => {
  const named = (name: string, picked: CardMarkName[], more?: Partial<CardDesign>) => {
    render(
      <ReaderCard
        account={{ ...account(null), name }}
        reading={undefined}
        achievements={undefined}
        onVerifyEmail={vi.fn()}
        design={{ paper: "kraft", marks: picked, ...more }}
      />,
    )
    const text = screen.getAllByText(name)[0]!.parentElement!
    return { text, row: text.parentElement!.closest<HTMLElement>("[style]")! }
  }

  const room = (row: HTMLElement) => row.style.getPropertyValue("--name-room-wide")
  /** What the line's width is divided by to get the name's size: its own width in ems. */
  const ems = (text: HTMLElement) =>
    Number(/100cqw \/ ([\d.]+)\)/.exec(text.style.getPropertyValue("--name-size"))![1])

  it("prints a name over any ink and embossing, across the whole card", () => {
    expect(room(named("Morgan Reader", ["hotOffPress", "goldSeal", "firstComment"]).row)).toBe(
      "0px",
    )
    expect(room(named("Morgan Reader", ["wellRead"], { paper: "cloth" }).row)).toBe("0px")
  })

  it("keeps a name clear of stickers and wax", () => {
    const covered = named("Morgan Reader", ["courts", "waxSeal", "barcode"])
    expect(parseInt(room(covered.row))).toBeGreaterThan(250)
  })

  it("sizes a name by its letters, from full size to half, in a box of one height", () => {
    const { text } = named("Alexandria Montgomery-Featherstone", [])
    expect(text.style.getPropertyValue("--name-size")).toMatch(/^clamp\(1\.875rem, .+, 3\.75rem\)$/)
    expect(text).toHaveClass("md:min-h-15")
    // Measured in the font, tracking included, these are 11.99 and 3.07.
    expect(ems(text)).toBeGreaterThan(11.99)
    expect(ems(text)).toBeLessThan(13.5)
    expect(ems(named("WWWMMM", []).text)).toBeGreaterThan(3.07)
    expect(ems(named("illi", []).text)).toBeLessThan(1)
    expect(ems(named("\u6797\u5fd7\u73b2", []).text)).toBe(3)
  })
})

describe("wear that slides", () => {
  const kraft = (wear: CardWearName[], placed?: CardDesign["placed"]): CardDesign => ({
    paper: "kraft",
    wear,
    placed,
  })

  it("moves a stain anywhere, and keeps its middle on the card", () => {
    expect(placeOf(kraft(["coffee"], { coffee: { x: -20, y: -40 } }), "coffee")).toEqual({
      x: -20,
      y: -40,
      scale: 100,
    })
    const [far] = wearPictures(kraft(["coffee"], { coffee: { x: 500, y: 500 } }), ["coffee"])
    expect(far!.at).toMatch(/^calc\(100% \+ 180\.0px .* calc\(100% \+ 180\.0px/)
  })

  it("leaves what belongs to an edge or a corner where it is", () => {
    for (const name of ["corner", "scuffs", "creases", "dirt"] as const)
      expect(placeOf(kraft([name], { [name]: { x: 10, y: 10 } }), name)).toMatchObject({
        x: 0,
        y: 0,
      })
  })

  it("moves tears with the folds they start at, or by themselves without folds", () => {
    const slide = { folds: { x: 10, y: -20 }, tears: { x: -5, y: 5 } }
    expect(placeOf(kraft(["tears", "folds"], slide), "tears")).toMatchObject(slide.folds)
    expect(placeOf(kraft(["tears"], slide), "tears")).toMatchObject(slide.tears)
  })

  it.each(["half", "thirds", "quarters", "sixths", "sixteenths"] as const)(
    "has its pictures for a card folded in %s",
    async (fold) => {
      const design: CardDesign = { paper: "kraft", wear: ["folds"], fold }
      const drawn = [
        ...wearPictures(design, ["folds"]),
        ...linePictures(design, ["folds"], "perforation"),
        ...linePictures(design, ["folds"], "strip"),
      ]
      for (const { wide, tall } of drawn)
        for (const url of [wide, tall]) expect((await sizeOf(url.slice(4, -1))).width).toBeTruthy()
      expect(drawn[0]!.wide).toContain(CARD_FOLDS[fold].picture)
    },
  )

  it("starts the tear at the middle of a card that was folded in half first", () => {
    const torn = (fold: CardFoldName) =>
      wearPictures({ paper: "kraft", wear: ["folds", "tears"], fold }, ["tears"])[0]!.at
    // It's drawn at 33.4%, and half of a picture that's drawn twice is 100%.
    expect(torn("half")).toBe("83.4% 50%")
    expect(torn("quarters")).toBe("83.4% 50%")
    expect(torn("sixteenths")).toBe("83.4% 50%")
    expect(torn("thirds")).toBe("0% 50%")
  })

  it("slides the side's tear by itself when no fold runs across", () => {
    const slide = { folds: { x: 10, y: -20 }, tears: { x: -5, y: 5 } }
    const design = { ...kraft(["tears", "folds"], slide), fold: "half" as const }
    expect(placeOf(design, "tears")).toMatchObject({ x: 10, y: 5 })
    expect(placeOf(design, "folds")).toMatchObject({ x: 10, y: 0 })
  })

  it("grows a stain from its middle, within its range", () => {
    const ring = (scale: number) =>
      wearPictures(kraft(["coffee"], { coffee: { scale } }), ["coffee"])[0]!
    expect(ring(100).size).toBe("calc(360px * var(--spot))")
    // The smallest cup.
    expect(ring(10).size).toBe("calc(306px * var(--spot))")
    expect(ring(900).size).toBe("calc(504px * var(--spot))")
    // 54% across and half of what it overhangs, so the middle stays at 54%.
    expect(ring(10).at).toContain("calc(54% + 12.2px")
  })

  it("brings dirt in from the edges as it grows, and pushes it back out as it shrinks", () => {
    const size = (scale?: number) =>
      wearPictures(kraft(["dirt"], { dirt: { scale } }), ["dirt"])[0]!.size
    expect([size(150), size(), size(50)]).toEqual(["100% 100%", "115% 115%", "130% 130%"])
  })

  it("cuts a smaller tear or corner out of the card where a smaller one is drawn", () => {
    const wear = ["tears", "corner", "scuffs"] as const
    const small = { scale: 50 }
    const design = kraft([...wear], { tears: small, corner: small, scuffs: small })
    const places = (list: { at: string; size: string }[]) => list.map(({ at, size }) => [at, size])
    const drawn = places(wearPictures(design, [...wear]))
    expect(places(outlinePictures(design, [...wear]))).toEqual(drawn)
    expect(drawn).toEqual([
      ["0% 50%", "200% 110%"],
      ["50% 0%", "104.5% 200%"],
      ["0% 0%", "103% 103%"],
      ["50% 50%", "101.5% 101.5%"],
    ])
  })

  it("widens creases together with what they do to the holes and the strip", () => {
    const design = kraft(["creases"], { creases: { scale: 130 } })
    const [creases] = wearPictures(design, ["creases"])
    expect(creases!.size).toBe("130% 100%")
    for (const line of ["perforation", "strip"] as const)
      expect(linePictures(design, ["creases"], line)[0]).toMatchObject({
        size: creases!.size,
        at: creases!.at,
      })
  })

  it("never shows the mail's marks at exactly the card's size, which couldn't be moved", () => {
    for (let scale = 100; scale <= 140; scale++) {
      const [mail] = wearPictures(kraft(["mail"], { mail: { x: 20, y: -20, scale } }), ["mail"])
      expect(mail!.size).not.toBe("100% 100%")
      expect(mail!.at).toMatch(/^-?[\d.]+% -?[\d.]+%$/)
    }
  })

  it("cuts the card where the tears are drawn", () => {
    const design = kraft(["tears"], { tears: { x: 10, y: -20 } })
    const places = (list: { at: string; size: string }[]) => list.map(({ at, size }) => [at, size])
    expect(places(outlinePictures(design, ["tears"]))).toEqual([
      ["90% 50%", "200% 100%"],
      ["50% 20%", "100% 200%"],
    ])
    expect(places(wearPictures(design, ["tears"]))).toEqual(
      places(outlinePictures(design, ["tears"])),
    )
  })

  it("moves the folds' damage to the holes and the strip across with them, not down", () => {
    const design = kraft(["folds", "scuffs"], { folds: { x: 10, y: -20 } })
    const [across] = wearPictures(design, ["folds"])[0]!.at.split(" ")
    for (const line of ["perforation", "strip"] as const) {
      const [folds, scuffs] = linePictures(design, ["folds", "scuffs"], line)
      expect(folds!.at).toBe(`${across} 0`)
      expect(scuffs!.at).toBe("50% 50%")
    }
  })
})
