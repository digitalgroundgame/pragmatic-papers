import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import React, { useState } from "react"
import { useArgs } from "storybook/preview-api"
import { expect, fn, within } from "storybook/test"

import { Button } from "@/components/ui/button"
import type { HeldAchievement, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"
import { STAND_INS } from "@/stories/fixtures/cardPieces"
import { getStagingPieces } from "@/stories/stagingPieces"
import { cn } from "@/utilities/utils"

import {
  CardHolder,
  DesignDivider,
  DesignMark,
  DesignPaper,
  DesignWear,
  WornEdge,
} from "./CardLayers"
import { BASIC_PIECES } from "./basicPieces"
import {
  CARD_FOLDS,
  CARD_INKS,
  CARD_PIECE_AGES,
  CARD_WEAR,
  type CardDesign,
  type CardFoldName,
  type CardInkName,
  type CardPieceAge,
  type CardWearName,
  markOf,
  paperOf,
  PLASTIC,
} from "./cardDesign"
import type { CardPieces } from "./cardPieces"
import { describeCard, keysOfKind, randomCard } from "./randomCard"
import { ReaderCard } from "./ReaderCard"

// Read before the controls are made, so that they list whatever staging has.
const staging = process.env.STORIES_IN_TESTS ? null : await getStagingPieces()
const pieces: CardPieces = { ...BASIC_PIECES, ...(staging ?? STAND_INS) }
const labelOf = (key: string) => pieces[key]?.name ?? key

const papers = [PLASTIC, ...keysOfKind(pieces, "paper")]
const trims = keysOfKind(pieces, "trim")
const corners = keysOfKind(pieces, "corners")
const folds = Object.keys(CARD_FOLDS) as CardFoldName[]
const inks = Object.keys(CARD_INKS) as CardInkName[]
const ages = Object.keys(CARD_PIECE_AGES) as CardPieceAge[]
const perforations = keysOfKind(pieces, "perforation")
const wears = Object.keys(CARD_WEAR) as CardWearName[]
const marks = keysOfKind(pieces, "mark")
const stuck = marks.filter((mark) => markOf(mark, pieces).kind === "stuck")

const reading: MyReading = {
  articlesRead: 14,
  volumesRead: 1,
  daysVisited: 23,
  currentStreak: 4,
  longestStreak: 9,
  volumes: [],
  next: null,
  recent: [],
}

const earned = (label: string, description: string, starter: string | null = null) => ({
  key: label,
  label,
  description,
  starter,
  badge: null,
  earnedAt: "2026-10-18T12:00:00.000Z",
})

/** The first two are real; the rest show how a full card looks. */
const achievements: HeldAchievement[] = [
  earned("Early member", "One of the first readers to make an account.", "early-member"),
  earned("Email verified", "Your sign-in provider verified your email address.", "verified"),
  earned("First article", "Read an article to the end.", "first-article"),
  earned("Cover to cover", "Read every article in a volume.", "cover-to-cover"),
  earned("First comment", "Joined the discussion under an article.", "first-comment"),
  earned("Night owl", "Finished an article after midnight.", "night-owl"),
  earned("Listener", "Listened to an article to the end.", "listener"),
]

const SIGNATURE =
  "M18 46C22 30 28 14 32 14S34 36 38 40S50 12 55 12S52 46 60 46S72 32 69 30S60 44 70 45S80 30 84 32S82 46 88 44S98 28 100 34S90 62 84 58S104 42 112 34S108 48 116 44S124 30 128 34S126 46 134 42M160 48C162 34 166 14 170 14M154 18C176 4 196 16 172 32C186 36 188 48 200 44S212 32 206 32S200 46 212 45S222 30 226 34S224 46 234 42S246 10 244 14S238 46 248 44S256 34 252 34S250 46 262 44S272 30 276 36S292 34 304 26"

const axes = ["x", "y", "scale"] as const

/** The wear that moves or changes size, and the control for each. */
const sliders = wears.flatMap((wear) => {
  const layer: { slides?: Record<"x" | "y", readonly number[]>; scales?: readonly number[] } =
    CARD_WEAR[wear]
  return axes.flatMap((axis) => {
    const range = axis === "scale" ? layer.scales : layer.slides?.[axis]
    if (!range) return []
    const [min, max] = range
    return {
      wear,
      axis,
      arg: `${wear}-${axis}` as const,
      min,
      max,
      rest: axis === "scale" ? 100 : 0,
    }
  })
})

interface CardExampleProps
  extends
    Partial<Record<CardWearName, boolean>>,
    Partial<Record<`${CardWearName}-${(typeof axes)[number]}`, number>> {
  paper: string
  trim: string
  corners: string
  perforation: string
  firstMark: string
  secondMark: string
  thirdMark: string
  inkColor: CardInkName | "own"
  pieceAge: CardPieceAge
  fold: CardFoldName
  side: "front" | "back"
  signed: boolean
  name: string
  photo: boolean
  earnedCount: number
}

const inkAll = (color: CardInkName) =>
  Object.fromEntries(marks.filter((mark) => markOf(mark, pieces).ink).map((mark) => [mark, color]))

const designOf = (args: CardExampleProps): CardDesign => ({
  pieces,
  paper: args.paper,
  trim: args.trim === "none" ? undefined : args.trim,
  corners: args.corners === "none" ? undefined : args.corners,
  perforation: args.perforation === "none" ? undefined : args.perforation,
  wear: wears.filter((wear) => args[wear]),
  fold: args.folds ? args.fold : undefined,
  placed: Object.fromEntries(
    wears.map((wear) => [
      wear,
      { x: args[`${wear}-x`], y: args[`${wear}-y`], scale: args[`${wear}-scale`] },
    ]),
  ),
  marks: [args.firstMark, args.secondMark, args.thirdMark].filter((mark) => mark !== "none"),
  inks: args.inkColor === "own" ? undefined : inkAll(args.inkColor),
  ages: Object.fromEntries(stuck.map((mark) => [mark, args.pieceAge])),
})

/** The controls' choices that make a design. */
const choicesOf = ({
  marks: [first, second, third] = [],
  wear,
  placed,
  inks: inkColors,
  ages: pieceAges,
  ...rest
}: CardDesign) => ({
  trim: "none" as const,
  corners: "none" as const,
  perforation: "none" as const,
  fold: "sixths" as const,
  ...Object.fromEntries(Object.entries(rest).filter(([, choice]) => choice)),
  firstMark: first ?? "none",
  secondMark: second ?? "none",
  thirdMark: third ?? "none",
  inkColor: Object.values(inkColors ?? {})[0] ?? "own",
  pieceAge: Object.values(pieceAges ?? {})[0] ?? "used",
  ...Object.fromEntries(wears.map((name) => [name, wear?.includes(name) ?? false])),
  ...Object.fromEntries(
    sliders.map(({ arg, wear: name, axis, rest: still }) => [arg, placed?.[name]?.[axis] ?? still]),
  ),
})

const reader: AccountSummary = {
  name: "Morgan Reader",
  email: "morgan@example.com",
  image: "/seed-fixtures/avatars/owl.svg",
  joinedAt: "2026-10-18T12:00:00.000Z",
  role: null,
  settings: { cardBackground: null },
  choices: { cardBackground: [] },
  managedInAdmin: false,
}

/** One card, from the choices in the controls. */
const CardExample: React.FC<CardExampleProps> = (args) => {
  const { side, signed, name, photo, earnedCount } = args
  return (
    <ReaderCard
      key={side}
      account={{ ...reader, name, image: photo ? reader.image : null }}
      reading={reading}
      achievements={{ achievements: achievements.slice(0, earnedCount) }}
      onVerifyEmail={fn()}
      design={designOf(args)}
      pieces={pieces}
      startsTurned={side === "back"}
      signature={signed ? SIGNATURE : null}
    />
  )
}

/** Deals a card at random, to look for layers that don't work together. */
const Randomize: React.FC<{ design: CardDesign; onDeal: (design: CardDesign) => void }> = ({
  design,
  onDeal,
}) => {
  const [past, setPast] = useState<CardDesign[]>([])
  const last = past.at(-1)
  return (
    <div className="mb-6 space-y-3">
      <div className="flex gap-3">
        <Button
          onClick={() => {
            setPast([...past, design])
            onDeal(randomCard(pieces))
          }}
        >
          Randomize
        </Button>
        <Button
          variant="outline"
          disabled={!last}
          onClick={() => {
            if (last) onDeal(last)
            setPast(past.slice(0, -1))
          }}
        >
          Previous
        </Button>
      </div>
      <p className="text-muted-foreground min-h-15 text-sm">{describeCard(design)}</p>
      {staging ? null : (
        <p className="text-sm">
          Staging&apos;s pieces didn&apos;t load, so the plain shapes here stand in for them.
        </p>
      )}
    </div>
  )
}

const markControl = {
  options: ["none", ...marks],
  control: {
    type: "select",
    labels: {
      none: "None",
      ...Object.fromEntries(marks.map((mark) => [mark, labelOf(mark)])),
    },
  },
} as const

const unworn = Object.fromEntries([
  ...wears.map((wear) => [wear, false]),
  ...sliders.map(({ arg, rest }) => [arg, rest]),
])

/**
 * The pieces are the ones published to staging, but for any set to "Not out yet" there. The site's
 * repo only has the basic ones.
 *
 * A reader's card is made of layers: one paper, a trim if they have one, up to four marks
 * (seals, postage stamps, ink stamps), and what it's been through. Press Randomize, or change the
 * controls under the first card, to try a mix. The line under the button names what's on it. This page is the easiest place to do it on a phone, where a single story hides them.
 */
const meta = {
  title: "Components/Account/Card designs",
  component: CardExample,
  args: {
    paper: "blueprint-paper",
    trim: "gold-trim",
    corners: "none",
    perforation: "perforation-pinholes",
    ...unworn,
    firstMark: "stamp-elections",
    secondMark: "wax-seal",
    thirdMark: "none",
    inkColor: "own",
    pieceAge: "used",
    fold: "sixths",
    side: "front",
    signed: true,
    name: "Morgan Reader",
    photo: true,
    earnedCount: 5,
  },
  argTypes: {
    paper: {
      options: papers,
      control: {
        type: "select",
        labels: Object.fromEntries(
          papers.map((paper) => [paper, paperOf({ paper, pieces }).label]),
        ),
      },
    },
    trim: {
      options: ["none", ...trims],
      control: {
        type: "select",
        labels: {
          none: "None",
          ...Object.fromEntries(trims.map((trim) => [trim, labelOf(trim)])),
        },
      },
    },
    corners: {
      options: ["none", ...corners],
      control: {
        type: "select",
        labels: {
          none: "None",
          ...Object.fromEntries(corners.map((name) => [name, labelOf(name)])),
        },
      },
    },
    perforation: {
      options: ["none", ...perforations],
      control: {
        type: "select",
        labels: {
          none: "None",
          ...Object.fromEntries(perforations.map((p) => [p, labelOf(p)])),
        },
      },
    },
    firstMark: { name: "first mark", ...markControl },
    secondMark: { name: "second mark", ...markControl },
    thirdMark: { name: "third mark", ...markControl },
    inkColor: {
      name: "ink color",
      description: "For every ink stamp on the card",
      options: ["own", ...inks],
      control: {
        type: "select",
        labels: {
          own: "Each stamp's own",
          ...Object.fromEntries(inks.map((ink) => [ink, CARD_INKS[ink].label])),
        },
      },
    },
    pieceAge: {
      name: "sticker age",
      description: "For every sticker, postage stamp and label on the card",
      options: ages,
      control: {
        type: "inline-radio",
        labels: Object.fromEntries(ages.map((age) => [age, CARD_PIECE_AGES[age].label])),
      },
    },
    fold: {
      name: "folded",
      options: folds,
      control: {
        type: "inline-radio",
        labels: Object.fromEntries(folds.map((fold) => [fold, CARD_FOLDS[fold].label])),
      },
      if: { arg: "folds" },
      table: { category: "Wear" },
    },
    side: { options: ["front", "back"], control: "inline-radio" },
    signed: { control: "boolean", description: "Shown on the back" },
    name: { control: "text" },
    photo: { control: "boolean" },
    earnedCount: {
      name: "achievements",
      control: { type: "range", min: 0, max: achievements.length },
    },
    ...Object.fromEntries(
      wears.map((wear) => [
        wear,
        {
          name: CARD_WEAR[wear].label.toLowerCase(),
          control: "boolean",
          table: { category: "Wear" },
        },
      ]),
    ),
    ...Object.fromEntries(
      sliders.map(({ wear, axis, arg, min, max }) => [
        arg,
        {
          name: `${CARD_WEAR[wear].label.toLowerCase()}, ${{ x: "across", y: "down", scale: "size" }[axis]}`,
          description:
            wear === "tears" && axis !== "scale"
              ? "With folds on too, the tears go where the folds go"
              : undefined,
          control: { type: "range", min, max },
          if: { arg: wear },
          table: { category: "Where the wear is, and its size" },
        },
      ]),
    ),
  },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CardExample>

export default meta
type Story = StoryObj<typeof meta>

const sources = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll("section [data-mark]")].map((img) =>
    img.getAttribute("data-mark"),
  )

export const TryYourOwn: Story = {
  args: { folds: true, corner: true },
  render: function Render(args) {
    const [, updateArgs] = useArgs<CardExampleProps>()
    return (
      <>
        <Randomize
          design={designOf(args)}
          onDeal={(design) => updateArgs(choicesOf(design) as Partial<CardExampleProps>)}
        />
        {/* Tall enough for every card, so one that sticks out further does so from its middle. */}
        <div className="grid min-h-150 items-center *:min-w-0">
          <CardExample {...args} />
        </div>
      </>
    )
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("button", { name: "Randomize" })).toBeEnabled()
    await expect(canvas.getByText(/^Blueprint · Gold foil · Pinholes/)).toBeInTheDocument()
    await expect(canvasElement.querySelector("[data-paper=blueprint-paper]")).toBeInTheDocument()
    await expect(canvasElement.querySelector("[data-trim=gold-trim]")).toBeInTheDocument()
    await expect(canvasElement.querySelector("[data-wear='corner folds']")).toBeInTheDocument()
    await expect(sources(canvasElement)).toEqual(["stamp-elections", "wax-seal"])
  },
}

const none = { secondMark: "none", thirdMark: "none" } as const

export const GreenClothAndGold: Story = {
  args: { paper: "cloth-paper", trim: "gold-trim", firstMark: "gold-seal", ...none },
}

export const Telegram: Story = {
  args: {
    paper: "telegram-paper",
    trim: "none",
    perforation: "perforation-slits",
    folds: true,
    dirt: true,
    firstMark: "ink-telegram",
    ...none,
  },
}

/** The ink's mask reaches the bottom of every letter, however tight the line. */
export const LettersThatHang: Story = {
  args: { name: "Peggy Quigley", trim: "none", firstMark: "none", ...none },
  play: async ({ canvas }) => {
    const name = canvas.getAllByText("Peggy Quigley")[0]!
    const pen = document.createElement("canvas").getContext("2d")!
    pen.font = getComputedStyle(name).font
    const { fontBoundingBoxAscent, actualBoundingBoxDescent } = pen.measureText("Peggy Quigley")
    await expect(name.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      Math.floor(fontBoundingBoxAscent + actualBoundingBoxDescent),
    )
  },
}

const nameLine = (canvas: { getAllByText: (text: string) => HTMLElement[] }, name: string) => {
  const words = canvas.getAllByText(name)[0]!
  const line = words.parentElement!
  return { words, line, size: parseFloat(getComputedStyle(line).fontSize) }
}
const isWide = () => window.matchMedia("(min-width: 48rem)").matches

/** It runs over the postmark up to the seal, and shrinks only as much as it takes to fit there. */
export const LongName: Story = {
  args: {
    name: "Christopher Montgomery",
    paper: "kraft-paper",
    trim: "none",
    firstMark: "wax-seal-plum",
    secondMark: "postmark",
    thirdMark: "none",
    inkColor: "black",
  },
  play: async ({ canvas }) => {
    if (!isWide()) return
    const { words, line, size } = nameLine(canvas, "Christopher Montgomery")
    await expect(size).toBeGreaterThan(45)
    await expect(size).toBeLessThan(60)
    await expect(words.getClientRects()).toHaveLength(1)
    await expect(words.offsetWidth).toBeLessThanOrEqual(line.clientWidth)
    await expect(words.offsetWidth).toBeGreaterThan(line.clientWidth * 0.93)
    await expect(line.clientHeight).toBe(60)
  },
}

/** Two lines at half size, as tall as one. */
export const NameTooLong: Story = {
  args: { ...LongName.args, name: "Alexandria Montgomery-Featherstonehaugh the Third" },
  play: async ({ canvas }) => {
    if (!isWide()) return
    const { line, size } = nameLine(canvas, "Alexandria Montgomery-Featherstonehaugh the Third")
    await expect(size).toBe(30)
    await expect(line.clientHeight).toBe(60)
  },
}

export const MarbledWithABookplate: Story = {
  args: {
    paper: "marbled-paper",
    trim: "copper-trim",
    perforation: "none",
    firstMark: "label-bookplate",
    ...none,
  },
}

export const LooseLeaf: Story = {
  args: {
    paper: "loose-leaf-paper",
    trim: "none",
    coffee: true,
    creases: true,
    firstMark: "sticker-coffee",
    ...none,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    // By label, because the side that faces away is hidden from roles.
    const side = (label: string) => canvasElement.querySelector(`section[aria-label="${label}"]`)!
    const front = side("Your card")
    const back = side("Back of your card")
    await expect(front.querySelector("[data-punched=left]")).toBeInTheDocument()
    await expect(back.querySelector("[data-punched=right]")).toBeInTheDocument()
    await expect(back.clientHeight).toBe(front.clientHeight)
    // The turn button is in one place, so a card can be flipped back and forth without moving.
    const spot = (card: Element) => {
      const { offsetLeft, offsetTop } = card.querySelector<HTMLElement>("[data-turn]")!
      return [offsetLeft, offsetTop]
    }
    await expect(spot(back)).toEqual(spot(front))
    await userEvent.click(canvas.getByRole("button", { name: "Flip to the back" }))
    await expect(canvas.getByRole("button", { name: "Flip to the front" })).toHaveFocus()
    await expect(canvas.queryByRole("button", { name: "Flip to the back" })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Flip to the front" }))
  },
}

/** A stuck piece covers the perforated line: the first one on a phone, and the second on a wider card. */
export const StampOverTheLine: Story = {
  args: {
    paper: "loose-leaf-paper",
    trim: "none",
    corners: "leather-corners",
    perforation: "perforation-fine",
    creases: true,
    dirt: true,
    firstMark: "stamp-first-edition",
    secondMark: "stamp-courts",
    thirdMark: "none",
  },
}

/** Neither seal is on the line, or on the totals beside the lower one. */
export const SealsOffTheLine: Story = {
  args: {
    paper: "kraft-paper",
    trim: "none",
    perforation: "perforation-slits",
    firstMark: "wax-seal-navy",
    secondMark: "silver-seal",
    thirdMark: "none",
  },
  play: async ({ canvas, canvasElement }) => {
    const box = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect()
    const line = box("[data-perforation]")
    const middle = (line.top + line.bottom) / 2
    const lower = box("[data-mark=silver-seal]")
    await expect(lower.bottom).toBeLessThan(middle)
    await expect(box("[data-mark=wax-seal-navy]").bottom).toBeLessThan(middle)
    const [total] = canvas.getAllByText("days visited")
    await expect(total!.getBoundingClientRect().right).toBeLessThan(lower.left - 100)
  },
}

/** A phone's marks have a row of their own, off the totals, the line and the pins. */
export const OnAPhone: Story = {
  args: {
    paper: "kraft-paper",
    trim: "none",
    perforation: "perforation-slits",
    firstMark: "gold-seal",
    secondMark: "stamp-courts",
    thirdMark: "label-barcode",
    earnedCount: 5,
  },
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvas, canvasElement }) => {
    const box = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect()
    const line = box("[data-divider=punched] [data-perforation]")
    const card = canvas.getByRole("region", { name: "Your card" }).getBoundingClientRect()
    const [total] = canvas.getAllByText("days visited")
    const row = ["gold-seal", "stamp-courts", "label-barcode"].map((name) =>
      box(`[data-mark=${name}]`),
    )
    for (const [index, mark] of row.entries()) {
      await expect(mark.top).toBeGreaterThan(total!.getBoundingClientRect().bottom)
      await expect(mark.bottom).toBeLessThan((line.top + line.bottom) / 2)
      await expect(mark.right).toBeLessThan(row[index + 1]?.left ?? card.right)
    }
    const pins = canvas.getAllByRole("listitem").map((pin) => pin.getBoundingClientRect())
    const flip = canvas.getByRole("button", { name: "Flip to the back" }).getBoundingClientRect()
    await expect(
      Math.abs((pins[0]!.top + pins[0]!.bottom - flip.top - flip.bottom) / 2),
    ).toBeLessThan(4)
  },
}

export const TobaccoLeaf: Story = {
  args: {
    paper: "tobacco-paper",
    trim: "copper-trim",
    scuffs: true,
    firstMark: "wax-seal-honey",
    ...none,
  },
}

export const KraftInThePost: Story = {
  args: {
    paper: "kraft-paper",
    trim: "none",
    perforation: "perforation-wide",
    mail: true,
    creases: true,
    corner: true,
    scuffs: true,
    firstMark: "stamp-newsletter",
    secondMark: "wax-seal",
    thirdMark: "postmark",
  },
}

export const CreamEmbossed: Story = {
  args: {
    paper: "cream-paper",
    trim: "none",
    water: true,
    tears: true,
    firstMark: "embossed-seal",
    secondMark: "wax-seal",
    thirdMark: "none",
  },
}

export const CreamAndGold: Story = {
  args: { paper: "cream-paper", trim: "gold-trim", firstMark: "gold-seal", ...none },
}

export const LibraryCard: Story = {
  args: {
    paper: "library-paper",
    trim: "none",
    perforation: "perforation-zigzag",
    coffee: true,
    dirt: true,
    scuffs: true,
    firstMark: "ink-late-edition",
    secondMark: "stamp-first-edition",
    thirdMark: "none",
  },
}

export const PlasticLibraryCard: Story = {
  args: { paper: "plastic", trim: "none", firstMark: "label-barcode", ...none },
}

export const SignedBack: Story = {
  args: { ...PlasticLibraryCard.args, side: "back" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", { name: "Signed by Morgan Reader" }),
    ).toBeInTheDocument()
  },
}

export const UnsignedBack: Story = {
  args: { ...GreenClothAndGold.args, side: "back", signed: false },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement)
    await expect(card.getByText("Not signed yet")).toBeInTheDocument()
    await expect(card.queryByRole("img", { name: /signed by/i })).not.toBeInTheDocument()
  },
}

export const NightReader: Story = {
  args: {
    paper: "plastic",
    trim: "silver-trim",

    firstMark: "stamp-night-owl",
    secondMark: "none",
    thirdMark: "none",
  },
}

export const Scrapbook: Story = {
  args: {
    paper: "kraft-paper",
    trim: "none",
    corners: "leather-corners",
    creases: true,
    firstMark: "sticker-whole-thing",
    secondMark: "wax-seal-navy",
    thirdMark: "ink-well-read",
  },
}

export const GiltInLeather: Story = {
  args: {
    paper: "cloth-paper",
    trim: "gold-trim",
    corners: "leather-corners",
    folds: true,
    dirt: true,
    firstMark: "gold-seal",
    secondMark: "wax-seal-orange",
    thirdMark: "none",
  },
  play: async ({ canvasElement }) => {
    // One leather for both sides, outside what turns over.
    for (const part of ["backing", "corners"]) {
      const leather = canvasElement.querySelectorAll(`[data-${part}=leather-corners]`)
      await expect(leather).toHaveLength(1)
      await expect(leather[0]!.closest(".transform-3d")).toBeNull()
    }
    await expect(canvasElement.querySelector("[data-trim=gold-trim]")).toBeInTheDocument()
  },
}

export const EveryPaper: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3">
      {papers.map((paper) => (
        <li key={paper} className="space-y-2 text-sm">
          <div className="relative aspect-3/2 overflow-hidden rounded-sm shadow-md">
            <DesignPaper design={{ pieces, paper }} />
          </div>
          {paperOf({ paper, pieces }).label}
        </li>
      ))}
    </ul>
  ),
}

export const EveryTrim: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid gap-6 sm:grid-cols-2">
      {trims.flatMap((trim) =>
        (["cream-paper", "cloth-paper"] as const).map((paper) => (
          <li key={`${trim} ${paper}`} className="space-y-2 text-sm">
            <div className="relative aspect-2/1 overflow-hidden rounded-sm shadow-md">
              <DesignPaper design={{ pieces, paper, trim }} />
            </div>
            {labelOf(trim)}
          </li>
        )),
      )}
    </ul>
  ),
}

export const EveryCorner: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid gap-6 sm:grid-cols-2">
      {corners.flatMap((name) =>
        [undefined, ...trims].map((trim) => (
          <li key={`${name} ${trim}`} className="space-y-2 text-sm">
            <div className="p-2">
              <CardHolder design={{ pieces, paper: "cloth-paper", corners: name }}>
                <div className="relative aspect-2/1 overflow-hidden rounded-sm">
                  <DesignPaper design={{ pieces, paper: "cloth-paper", trim }} />
                </div>
              </CardHolder>
            </div>
            {labelOf(name)}
            {trim ? ` over ${labelOf(trim).toLowerCase()}` : null}
          </li>
        )),
      )}
    </ul>
  ),
}

const WornSwatch: React.FC<{ design: CardDesign; label: string }> = ({ design, label }) => (
  <li className="space-y-2 text-sm">
    <WornEdge design={design}>
      <div className="relative aspect-2/3 sm:aspect-3/2">
        <DesignPaper design={design} />
        <DesignWear design={design} />
      </div>
    </WornEdge>
    {label}
  </li>
)

export const EveryPerforation: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid gap-6">
      {perforations.flatMap((perforation) =>
        [undefined, wears].map((wear) => {
          const design: CardDesign = { pieces, paper: "kraft-paper", perforation, wear }
          return (
            <li key={`${perforation} ${wear ? "worn" : "new"}`} className="space-y-2 text-sm">
              <div className="relative isolate h-16 overflow-hidden rounded-sm shadow-md">
                <DesignPaper design={design} />
                <div className="absolute inset-x-0 top-1/2">
                  <DesignDivider design={design} />
                </div>
              </div>
              {labelOf(perforation)}
              {wear ? ", worn" : null}
            </li>
          )
        }),
      )}
    </ul>
  ),
}

export const EveryWear: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-8">
      {wears.map((wear) => (
        <WornSwatch
          key={wear}
          design={{ pieces, paper: "kraft-paper", wear: [wear] }}
          label={CARD_WEAR[wear].label}
        />
      ))}
      <WornSwatch design={{ pieces, paper: "kraft-paper", wear: wears }} label="All of them" />
    </ul>
  ),
}

const fullDesigns: CardDesign[] = [
  { pieces, paper: "cream-paper" },
  {
    pieces,
    paper: "cloth-paper",
    trim: "silver-trim",
    marks: ["ink-hot-off-press", "gold-seal", "ink-first-comment"],
  },
  {
    pieces,
    paper: "kraft-paper",
    trim: "silver-trim",
    marks: ["stamp-courts", "wax-seal", "label-barcode"],
  },
  {
    pieces,
    paper: "loose-leaf-paper",
    corners: "leather-corners",
    perforation: "perforation-wide",
    marks: ["stamp-elections"],
  },
]

const DesignSwitcher: React.FC = () => {
  const [design, setDesign] = useState(fullDesigns[0]!)
  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-3">
        {fullDesigns.map((choice) => (
          <Button key={choice.paper} variant="outline" onClick={() => setDesign(choice)}>
            {paperOf(choice).label}
          </Button>
        ))}
      </div>
      <ReaderCard
        account={reader}
        reading={reading}
        achievements={{ achievements }}
        onVerifyEmail={fn()}
        design={design}
        pieces={pieces}
      />
    </div>
  )
}

/** Whatever is on a card never moves or stretches it. Leather reaches past it evenly. */
export const OneHeight: Story = {
  parameters: { controls: { disable: true } },
  render: () => <DesignSwitcher />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const card = canvas.getByRole("region", { name: "Your card" })
    const plain = card.getBoundingClientRect()
    for (const choice of fullDesigns) {
      const { paper, corners: held } = choice
      await userEvent.click(canvas.getByRole("button", { name: paperOf(choice).label }))
      await expect(card.querySelector(`[data-paper=${paper}]`)).toBeInTheDocument()
      await expect(card.getBoundingClientRect()).toEqual(plain)
      const leather = canvasElement.querySelector("[data-backing]")?.getBoundingClientRect()
      await expect(!!leather).toBe(!!held)
      if (!leather) continue
      await expect([plain.top - leather.top, leather.bottom - plain.bottom]).toEqual([8, 8])
      await expect([plain.left - leather.left, leather.right - plain.right]).toEqual([8, 8])
    }
  },
}

/** Every piece is one the site's code doesn't name, so all it knows of them is what was published. */
export const PublishedPiecesOnly: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ReaderCard
      account={reader}
      reading={reading}
      achievements={{ achievements }}
      onVerifyEmail={fn()}
      design={{
        paper: "ledger-paper",
        trim: "rose-trim",
        perforation: "perforation-stars",
        marks: ["stamp-parks", "wax-seal-teal", "taken-down"],
      }}
      pieces={{
        "ledger-paper": {
          name: "Ledger",
          kind: "paper",
          tone: "light",
          tileSize: 560,
          textColor: "#1f1c18",
          mutedColor: "#57524a",
          image: BASIC_PIECES["cream-paper"].image,
        },
        "rose-trim": {
          name: "Rose foil",
          kind: "trim",
          paleBrightness: 0.8,
          image: STAND_INS["copper-trim"]!.image,
        },
        "perforation-stars": {
          name: "Stars",
          kind: "perforation",
          image: STAND_INS["perforation-wide"]!.image,
        },
        "stamp-parks": {
          name: "Parks",
          kind: "mark",
          finish: "postage",
          size: 132,
          tilt: 4,
          image: STAND_INS["stamp-world"]!.image,
        },
        "wax-seal-teal": {
          name: "Teal wax seal",
          kind: "mark",
          finish: "wax",
          size: 112,
          image: STAND_INS["wax-seal"]!.image,
        },
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const drawn = [...canvasElement.querySelectorAll<HTMLElement>("[data-mark]")]
    await expect(drawn.map(({ dataset }) => dataset.mark)).toEqual(["stamp-parks", "wax-seal-teal"])
    await expect(canvasElement.querySelector("[data-paper=ledger-paper]")).toBeInTheDocument()
  },
}

export const SlidWear: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-8">
      <WornSwatch
        design={{
          pieces,
          paper: "kraft-paper",
          wear: ["folds", "tears"],
          placed: { folds: { x: 10, y: -20 } },
        }}
        label="Folds, with their tears"
      />
      <WornSwatch
        design={{
          pieces,
          paper: "cream-paper",
          wear: ["coffee", "water"],
          placed: { coffee: { x: -30, y: -60 }, water: { x: 90, y: -50 } },
        }}
        label="Coffee ring and water stain"
      />
    </ul>
  ),
}

export const SmallAndLarge: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-8">
      {sliders
        .filter(({ axis }) => axis === "scale")
        .flatMap(({ wear, min, max }) =>
          [min, max].map((scale) => (
            <WornSwatch
              key={`${wear} ${scale}`}
              design={{ pieces, paper: "kraft-paper", wear: [wear], placed: { [wear]: { scale } } }}
              label={`${CARD_WEAR[wear].label} at ${scale}%`}
            />
          )),
        )}
    </ul>
  ),
}

export const EveryFold: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-8">
      {folds.map((fold) => (
        <WornSwatch
          key={fold}
          design={{ pieces, paper: "kraft-paper", wear: ["folds", "tears"], fold }}
          label={`Folded ${CARD_FOLDS[fold].label}, with its tears`}
        />
      ))}
    </ul>
  ),
}

/** Any stamp will do, and the site always has one. */
const stamp = marks.find((mark) => markOf(mark, pieces).ink)!

export const EveryInk: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="space-y-6">
      {(["library-paper", "cloth-paper"] as const).map((paper) => (
        <div
          key={paper}
          className={cn(
            paperOf({ paper, pieces }).theme,
            "text-foreground relative isolate overflow-hidden rounded-sm p-6",
          )}
        >
          <DesignPaper design={{ pieces, paper }} />
          <ul className="relative grid grid-cols-2 gap-6 sm:grid-cols-6">
            {inks.map((ink) => (
              <li key={ink} className="flex flex-col items-center justify-end gap-3 text-sm">
                <DesignMark pieces={pieces} name={stamp} ink={ink} />
                {CARD_INKS[ink].label}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  ),
}

/** Each piece ages by itself, so a new sticker can go on a battered card. */
export const EveryAge: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="space-y-6">
      {ages.map((age) => (
        <div key={age} className="light text-foreground relative isolate rounded-sm p-6">
          <DesignPaper design={{ pieces, paper: "kraft-paper" }} />
          <p className="relative mb-4 text-sm font-semibold">{CARD_PIECE_AGES[age].label}</p>
          <ul className="relative flex flex-wrap items-center gap-6">
            {stuck.map((mark) => (
              <li key={mark}>
                <DesignMark pieces={pieces} name={mark} age={age} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  ),
}

export const EveryMark: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="space-y-6">
      {(["cream-paper", "cloth-paper"] as const).map((paper) => (
        <div
          key={paper}
          className={`${paperOf({ paper, pieces }).theme} text-foreground relative isolate overflow-hidden rounded-sm p-6`}
        >
          <DesignPaper design={{ pieces, paper }} />
          <ul className="relative grid grid-cols-2 gap-8 sm:grid-cols-3">
            {marks.map((mark) => (
              <li
                key={mark}
                className="flex flex-col items-center justify-end gap-3 text-center text-sm"
              >
                <DesignMark pieces={pieces} name={mark} onDark={paper === "cloth-paper"} />
                {labelOf(mark)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  ),
}
