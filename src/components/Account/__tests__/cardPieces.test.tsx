import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { HeldAchievement } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

vi.mock("@/data/payload", () => ({ getPayloadClient: vi.fn() }))

import { getPayloadClient } from "@/data/payload"
import { STAND_INS } from "@/stories/fixtures/cardPieces"

import { pinPicture } from "../achievementPins"
import { BASIC_PIECES } from "../basicPieces"
import {
  type CardDesign,
  cornersPicture,
  drawable,
  markOf,
  type MarkSpot,
  markWidth,
  paperOf,
  perforationOf,
  placeMarks,
  trimOf,
} from "../cardDesign"
import { DesignDivider } from "../CardLayers"
import { toCardPieces } from "../cardPieces"
import { getCardPieces } from "../getCardPieces"
import { wearPlace } from "../PieceWear"
import { keysOfKind } from "../randomCard"
import { ReaderCard } from "../ReaderCard"

type Doc = Parameters<typeof toCardPieces>[0][number]
const doc = (key: string, kind: Doc["kind"], settings: Partial<Doc> = {}): Doc => ({
  key,
  name: `The ${key}`,
  kind,
  url: `/media/${key}-1a2b.webp`,
  width: 200,
  height: 100,
  ...settings,
})

const pieces = toCardPieces([
  doc("loose-leaf-paper", "paper", { tone: "dark", textColor: "#ffffff", punched: false }),
  doc("kraft-paper", "paper", { tone: "light", tileSize: 300, porous: true }),
  doc("gold-trim", "trim", { paleBrightness: 0.5, totalsColor: "#abcdef" }),
  doc("leather-corners", "corners"),
  doc("perforation-pinholes", "perforation"),
  doc("gold-seal", "mark", { finish: "foil", size: 60, tilt: 9, paleSaturation: 2 }),
  doc("postmark", "mark", { finish: "ink", size: 80, ink: "red" }),
  doc("pin-moon", "pin"),
])

describe("placeMarks", () => {
  it("leaves a narrow postmark over the stamp it cancels", () => {
    const narrow = toCardPieces([
      doc("postmark", "mark", { finish: "ink", size: 64 }),
      doc("stamp-courts", "mark", { finish: "postage", size: 132, width: 232, height: 289 }),
      doc("ink-well-read", "mark", { finish: "ink", size: 96 }),
    ])
    const placed = placeMarks(["stamp-courts", "ink-well-read", "postmark"], narrow)
    expect(markWidth("postmark", narrow)).toBeLessThan(140)
    expect(Object.fromEntries(placed.map(({ spot, name }) => [spot, name]))).toEqual({
      top: "ink-well-read",
      beside: "postmark",
      below: "stamp-courts",
    })
  })

  it.each([
    ["the site's own postmark", STAND_INS],
    [
      "a narrow one",
      {
        ...STAND_INS,
        ...toCardPieces([doc("postmark", "mark", { finish: "ink", size: 64 })]),
      },
    ],
  ])(
    "keeps the totals clear and the postmark on its stamp for every set of three, with %s",
    (_, published) => {
      const marks = keysOfKind({ ...BASIC_PIECES, ...published }, "mark")
      // The room between the card's edge and the totals.
      const narrow = (name: string) => markWidth(name, published) <= 140
      const wrong: string[] = []
      for (const first of marks) {
        for (const second of marks) {
          for (const third of marks) {
            const picked = [first, second, third]
            if (new Set(picked).size < picked.length) continue
            const placed = placeMarks(picked, published)
            const at = (spot: MarkSpot) => placed.find((mark) => mark.spot === spot)?.name
            const below = at("below")
            const strayed = picked.includes("postmark") && at("beside") !== "postmark"
            const covers =
              !below ||
              (!narrow(below) && picked.some((name) => name !== "postmark" && narrow(name)))
            if (strayed || covers) wrong.push(picked.join(", "))
          }
        }
      }
      expect(wrong).toEqual([])
    },
  )
})

describe("toCardPieces", () => {
  it("keeps only the settings a piece has", () => {
    expect(toCardPieces([doc("pin-moon", "pin", { tone: null, tilt: 0 })])).toEqual({
      "pin-moon": {
        name: "The pin-moon",
        kind: "pin",
        tilt: 0,
        image: { src: "/media/pin-moon-1a2b.webp", width: 200, height: 100 },
      },
    })
  })

  it("leaves out a piece with no picture", () => {
    expect(toCardPieces([doc("gold-seal", "mark", { url: null })])).toEqual({})
  })

  it("escapes what would end a CSS url early", () => {
    const [piece] = Object.values(
      toCardPieces([doc("gold-seal", "mark", { url: "/media/50% seal (1)'.webp" })]),
    )
    expect(piece!.image.src).toBe("/media/50%%20seal%20%281%29%27.webp")
  })
})

describe("published pieces", () => {
  it("are drawn with their own settings, in place of a basic one with the same key", () => {
    expect(paperOf({ paper: "loose-leaf-paper", pieces })).toMatchObject({
      theme: "dark",
      colors: { "--card-foreground": "#ffffff" },
      surface: {
        backgroundImage: "url(/media/loose-leaf-paper-1a2b.webp)",
        backgroundSize: "cover",
      },
      punched: false,
      porous: true,
    })
    expect(paperOf({ paper: "kraft-paper", pieces }).surface.backgroundSize).toBe("300px")
    expect(trimOf({ paper: "kraft-paper", trim: "gold-trim", pieces })).toMatchObject({
      image: "/media/gold-trim-1a2b.webp",
      onLight: "brightness(0.5)",
      totals: "#abcdef",
    })
    expect(cornersPicture({ paper: "kraft-paper", corners: "leather-corners", pieces })).toBe(
      "/media/leather-corners-1a2b.webp",
    )
    expect(
      perforationOf({ paper: "kraft-paper", perforation: "perforation-pinholes", pieces }),
    ).toBe("/media/perforation-pinholes-1a2b.webp")
    expect(markOf("gold-seal", pieces)).toMatchObject({
      kind: "pressed",
      size: 60,
      tilt: 9,
      onLight: "saturate(2)",
      image: { src: "/media/gold-seal-1a2b.webp", width: 200, height: 100 },
    })
    expect(markOf("postmark", pieces)).toMatchObject({ kind: "ink", ink: "red" })
    expect(pinPicture("night-owl", pieces)).toBe("/media/pin-moon-1a2b.webp")
  })

  it("leave a basic piece that hasn't been published as it comes with the site", () => {
    for (const missing of [undefined, {}, pieces]) {
      expect(paperOf({ paper: "cream-paper", pieces: missing })).toMatchObject({
        label: "Cream paper",
        surface: { backgroundImage: "url(/cards/cream-paper.webp)" },
      })
      expect(markOf("label-barcode", missing).image.src).toBe("/cards/label-barcode.webp")
      expect(pinPicture("verified", missing)).toBe("/cards/pin-mail.webp")
    }
  })

  it("ignore a key that belongs to another kind of piece", () => {
    const wrong = toCardPieces([doc("kraft-paper", "pin"), doc("gold-trim", "pin")])
    const design: CardDesign = { paper: "kraft-paper", trim: "gold-trim", pieces: wrong }
    expect(paperOf(design).label).toBe("Kraft paper")
    expect(trimOf(design)).toBeUndefined()
  })

  it("are placed by their own size and finish", () => {
    expect(markWidth("gold-seal", pieces)).toBe(120)
    const order = (finish: Doc["finish"]) =>
      placeMarks(
        ["gold-seal", "label-barcode"],
        toCardPieces([doc("gold-seal", "mark", { finish, size: 60 })]),
      ).map(({ name }) => name)
    expect(order("foil")).toEqual(["gold-seal", "label-barcode"])
    expect(order("wax")).toEqual(["label-barcode", "gold-seal"])
  })

  it.each([
    ["a stamp that leans right", "postage", 4, 232, "bottomRight", undefined],
    ["a stamp that leans left", "postage", -3, 232, "topRight", undefined],
    ["a round sticker that leans right", "stuck", 6, 289, "topRight", true],
    ["a round sticker that leans left", "stuck", -7, 289, "topLeft", true],
    ["a label", "stuck", 2, 376, "topLeft", false],
    ["wax", "wax", 6, 289, undefined, undefined],
  ] as const)("bend at a corner that suits %s", (_, finish, tilt, width, bend, round) => {
    const [key, piece] = ["any", doc("any", "mark", { finish, tilt, width, height: 289, size: 90 })]
    const mark = markOf(key, toCardPieces([piece]))
    expect([mark.bend, mark.round]).toEqual([bend, round])
  })

  it("keep the perforated line under a stamp by its published width and finish", () => {
    const gap = (settings: Partial<Doc>) => {
      const design: CardDesign = {
        paper: "kraft-paper",
        perforation: "perforation-pinholes",
        marks: ["gold-seal", "stamp-courts"],
        pieces: toCardPieces([
          doc("gold-seal", "mark", { finish: "foil", size: 60 }),
          doc("stamp-courts", "mark", settings),
        ]),
      }
      const { container } = render(<DesignDivider design={design} />)
      const under = container.querySelector<HTMLElement>("[data-divider=under]")
      if (!under) return null
      const at = (name: string) => parseFloat(under.style.getPropertyValue(name))
      return at("--to") - at("--from")
    }
    // Each picture is twice as wide as it's tall.
    expect(gap({ finish: "postage", size: 60 })! - gap({ finish: "postage", size: 40 })!).toBe(40)
    expect(gap({ finish: "foil", size: 60 })).toBeNull()
  })

  it("are on both sides of a reader's card", () => {
    const design: CardDesign = {
      paper: "kraft-paper",
      trim: "gold-trim",
      corners: "leather-corners",
      perforation: "perforation-pinholes",
      marks: ["gold-seal", "postmark"],
    }
    const { container } = render(
      <ReaderCard
        account={
          {
            name: "Morgan Reader",
            image: null,
            joinedAt: null,
            email: "m@example.com",
            settings: {},
          } as unknown as AccountSummary
        }
        reading={null}
        achievements={{
          achievements: [
            { key: "a", starter: "night-owl", label: "Night owl", description: "Read late." },
          ] as unknown as HeldAchievement[],
        }}
        onVerifyEmail={vi.fn()}
        design={design}
        pieces={pieces}
      />,
    )
    const html = container.innerHTML
    for (const key of ["kraft-paper", "gold-trim", "leather-corners", "gold-seal", "postmark"])
      expect(html).toContain(`/media/${key}-1a2b.webp`)
    expect(html.match(/pin-moon-1a2b/g)).toHaveLength(2)
    expect(html.match(/kraft-paper-1a2b/g)).toHaveLength(2)
    expect(html).not.toContain("/cards/pin-")
  })
})

describe("a design that names pieces by their keys", () => {
  const added = toCardPieces([
    doc("ledger-paper", "paper", { tone: "light", tileSize: 200, textColor: "#101010" }),
    doc("rose-trim", "trim", { totalsColor: "#ffc0cb" }),
    doc("brass-corners", "corners"),
    doc("perforation-stars", "perforation"),
    doc("stamp-parks", "mark", { finish: "postage", size: 50 }),
    doc("ink-draft", "mark", { finish: "ink", size: 50 }),
    doc("raised-seal", "mark", { finish: "embossed", size: 50 }),
    doc("half-made", "mark", { finish: "wax" }),
  ])

  it("draws pieces that were published", () => {
    const design = drawable({
      paper: "ledger-paper",
      trim: "rose-trim",
      corners: "brass-corners",
      perforation: "perforation-stars",
      marks: ["stamp-parks", "ink-draft", "raised-seal"],
      inks: { "ink-draft": "green" },
      pieces: added,
    })
    expect(paperOf(design)).toMatchObject({
      label: "The ledger-paper",
      theme: "theme-light",
      porous: true,
      surface: { backgroundImage: "url(/media/ledger-paper-1a2b.webp)", backgroundSize: "200px" },
    })
    expect(trimOf(design)).toMatchObject({ label: "The rose-trim", totals: "#ffc0cb" })
    expect(cornersPicture(design)).toBe("/media/brass-corners-1a2b.webp")
    expect(perforationOf(design)).toBe("/media/perforation-stars-1a2b.webp")
    expect(design.marks).toEqual(["stamp-parks", "ink-draft", "raised-seal"])
    expect(design.inks).toEqual({ "ink-draft": "green" })
    expect(markOf("stamp-parks", added)).toMatchObject({ kind: "stuck", embossed: false })
    expect(markOf("ink-draft", added).ink).toBe("black")
    expect(markOf("raised-seal", added)).toMatchObject({ kind: "pressed", embossed: true })
  })

  it("leaves out what was taken down, and falls back to cream paper", () => {
    const design = drawable({
      paper: "ledger-paper",
      trim: "rose-trim",
      corners: "brass-corners",
      perforation: "perforation-stars",
      marks: ["stamp-parks", "half-made", "constructor", "label-barcode"],
      ages: { "stamp-parks": "old" },
      pieces: toCardPieces([doc("half-made", "mark", { finish: "wax" })]),
    })
    expect(design).toMatchObject({ paper: "cream-paper", marks: ["label-barcode"] })
    expect([design.trim, design.corners, design.perforation]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it("won't draw a mark it knows nothing about", () => {
    expect(() => markOf("stamp-parks")).toThrow(/stamp-parks/)
  })

  it("wears a piece the same way every time, unlike another", () => {
    expect(wearPlace("stamp-parks")).toBe(wearPlace("stamp-parks"))
    expect(wearPlace("stamp-parks")).not.toBe(wearPlace("stamp-lakes"))
  })
})

describe("getCardPieces", () => {
  const find = vi.fn()
  beforeEach(() => {
    find.mockReset().mockResolvedValue({ docs: [doc("gold-seal", "mark")] })
    vi.mocked(getPayloadClient).mockResolvedValue({ find } as never)
  })

  it("asks for the pins, as any reader may", async () => {
    expect(Object.keys(await getCardPieces())).toEqual(["gold-seal"])
    const { collection, where, overrideAccess, pagination } = find.mock.calls[0]![0]
    expect({ collection, overrideAccess, pagination }).toEqual({
      collection: "card-pieces",
      overrideAccess: false,
      pagination: false,
    })
    expect(where).toEqual({ kind: { equals: "pin" } })
  })
  it("reads what a picture's address on production is worked out from", async () => {
    await getCardPieces()
    expect(find.mock.calls[0]![0].select).toMatchObject({
      url: true,
      filename: true,
      prefix: true,
      _objectKey: true,
    })
  })
})
