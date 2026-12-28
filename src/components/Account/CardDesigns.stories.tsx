import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import React from "react"
import { expect, fn, within } from "storybook/test"

import type { HeldAchievement, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { CardBack } from "./CardBack"
import { DesignMark, DesignPaper } from "./CardLayers"
import {
  CARD_MARKS,
  CARD_PAPERS,
  CARD_TRIMS,
  type CardDesign,
  type CardMarkName,
  type CardPaperName,
  type CardTrimName,
} from "./cardLayers"
import { ReaderCard } from "./ReaderCard"

const papers = Object.keys(CARD_PAPERS) as CardPaperName[]
const trims = Object.keys(CARD_TRIMS) as CardTrimName[]
const marks = Object.keys(CARD_MARKS) as CardMarkName[]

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

const achievements: HeldAchievement[] = [
  {
    key: "1",
    label: "Early member",
    description: "One of the first readers to make an account.",
    starter: "early-member",
    badge: null,
    earnedAt: "2026-10-18T12:00:00.000Z",
  },
  {
    key: "2",
    label: "Email verified",
    description: "Your sign-in provider verified your email address.",
    starter: "verified",
    badge: null,
    earnedAt: null,
  },
]

const SIGNATURE =
  "M18 46C22 30 28 14 32 14S34 36 38 40S50 12 55 12S52 46 60 46S72 32 69 30S60 44 70 45S80 30 84 32S82 46 88 44S98 28 100 34S90 62 84 58S104 42 112 34S108 48 116 44S124 30 128 34S126 46 134 42M160 48C162 34 166 14 170 14M154 18C176 4 196 16 172 32C186 36 188 48 200 44S212 32 206 32S200 46 212 45S222 30 226 34S224 46 234 42S246 10 244 14S238 46 248 44S256 34 252 34S250 46 262 44S272 30 276 36S292 34 304 26"

type MarkChoice = CardMarkName | "none"

interface CardExampleProps {
  paper: CardPaperName
  trim: CardTrimName | "none"
  firstMark: MarkChoice
  secondMark: MarkChoice
  thirdMark: MarkChoice
  side: "front" | "back"
  signed: boolean
  name: string
  photo: boolean
}

/** One card, from the choices in the controls. */
const CardExample: React.FC<CardExampleProps> = ({
  paper,
  trim,
  firstMark,
  secondMark,
  thirdMark,
  side,
  signed,
  name,
  photo,
}) => {
  const design: CardDesign = {
    paper,
    trim: trim === "none" ? undefined : trim,
    marks: [firstMark, secondMark, thirdMark].filter((mark) => mark !== "none"),
  }
  const account: AccountSummary = {
    name,
    email: "morgan@example.com",
    image: photo ? "/storybook-assets/owl.svg" : null,
    joinedAt: "2026-10-18T12:00:00.000Z",
    role: null,
    settings: { cardBackground: null },
    choices: { cardBackground: [] },
    managedInAdmin: false,
  }
  return side === "back" ? (
    <CardBack
      name={name}
      design={design}
      achievements={achievements}
      signature={signed ? SIGNATURE : undefined}
    />
  ) : (
    <ReaderCard
      account={account}
      reading={reading}
      achievements={{ achievements }}
      onVerifyEmail={fn()}
      design={design}
    />
  )
}

const markControl = {
  options: ["none", ...marks],
  control: {
    type: "select",
    labels: {
      none: "None",
      ...Object.fromEntries(marks.map((mark) => [mark, CARD_MARKS[mark].label])),
    },
  },
} as const

/**
 * A reader's card is made of layers: one paper, a trim if they have one, and up to three marks
 * (seals, postage stamps, ink stamps). Change the controls under the first card to try a mix.
 * This page is the easiest place to do it on a phone, where a single story hides them.
 */
const meta = {
  title: "Components/Account/Card designs",
  component: CardExample,
  args: {
    paper: "blueprint",
    trim: "gold",
    firstMark: "elections",
    secondMark: "waxSeal",
    thirdMark: "none",
    side: "front",
    signed: true,
    name: "Morgan Reader",
    photo: true,
  },
  argTypes: {
    paper: {
      options: papers,
      control: {
        type: "select",
        labels: Object.fromEntries(papers.map((paper) => [paper, CARD_PAPERS[paper].label])),
      },
    },
    trim: {
      options: ["none", ...trims],
      control: {
        type: "select",
        labels: {
          none: "None",
          ...Object.fromEntries(trims.map((trim) => [trim, CARD_TRIMS[trim].label])),
        },
      },
    },
    firstMark: { name: "first mark", ...markControl },
    secondMark: { name: "second mark", ...markControl },
    thirdMark: { name: "third mark", ...markControl },
    side: { options: ["front", "back"], control: "inline-radio" },
    signed: { control: "boolean", description: "Shown on the back" },
    name: { control: "text" },
    photo: { control: "boolean" },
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
  [...canvasElement.querySelectorAll("section img[src^='/cards/']")].map((img) =>
    img.getAttribute("src"),
  )

export const TryYourOwn: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-paper=blueprint]")).toBeInTheDocument()
    await expect(canvasElement.querySelector("[data-trim=gold]")).toBeInTheDocument()
    await expect(sources(canvasElement)).toEqual([
      "/cards/stamp-elections.webp",
      "/cards/wax-seal.webp",
    ])
  },
}

const none = { secondMark: "none", thirdMark: "none" } as const

export const GreenClothAndGold: Story = {
  args: { paper: "cloth", trim: "gold", firstMark: "goldSeal", ...none },
}

export const KraftInThePost: Story = {
  args: {
    paper: "kraft",
    trim: "none",
    firstMark: "newsletter",
    secondMark: "waxSeal",
    thirdMark: "postmark",
  },
}

export const CreamEmbossed: Story = {
  args: {
    paper: "cream",
    trim: "none",
    firstMark: "embossedSeal",
    secondMark: "waxSeal",
    thirdMark: "none",
  },
}

export const CreamAndGold: Story = {
  args: { paper: "cream", trim: "gold", firstMark: "goldSeal", ...none },
}

export const LibraryCard: Story = {
  args: {
    paper: "library",
    trim: "none",
    firstMark: "lateEdition",
    secondMark: "firstEdition",
    thirdMark: "none",
  },
}

export const Postcard: Story = {
  args: {
    paper: "postcard",
    trim: "none",
    firstMark: "floorTime",
    secondMark: "none",
    thirdMark: "postmark",
  },
}

export const PostcardWithoutAStamp: Story = {
  args: { paper: "postcard", trim: "none", firstMark: "none", ...none },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Place stamp here")).toBeInTheDocument()
  },
}

export const PostcardPicture: Story = {
  args: { ...Postcard.args, side: "back" },
}

export const PlasticLibraryCard: Story = {
  args: { paper: "plastic", trim: "none", firstMark: "barcode", ...none },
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
    trim: "silver",
    firstMark: "nightOwl",
    secondMark: "none",
    thirdMark: "none",
  },
}

export const Scrapbook: Story = {
  args: {
    paper: "kraft",
    trim: "corners",
    firstMark: "wholeThing",
    secondMark: "waxNavy",
    thirdMark: "wellRead",
  },
}

export const StitchedCloth: Story = {
  args: {
    paper: "cloth",
    trim: "stitched",
    firstMark: "copperSeal",
    secondMark: "waxHoney",
    thirdMark: "none",
  },
}

export const EveryPaper: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3">
      {papers.map((paper) => (
        <li key={paper} className="space-y-2 text-sm">
          <div className="relative aspect-3/2 overflow-hidden rounded-sm shadow-md">
            <DesignPaper design={{ paper }} />
          </div>
          {CARD_PAPERS[paper].label}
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
        (["cream", "cloth"] as const).map((paper) => (
          <li key={`${trim} ${paper}`} className="space-y-2 text-sm">
            <div className="relative aspect-2/1 overflow-hidden rounded-sm shadow-md">
              <DesignPaper design={{ paper, trim }} />
            </div>
            {CARD_TRIMS[trim].label}
          </li>
        )),
      )}
    </ul>
  ),
}

export const EveryMark: Story = {
  parameters: { controls: { disable: true } },
  render: () => (
    <div className="space-y-6">
      {(["cream", "cloth"] as const).map((paper) => (
        <div
          key={paper}
          className={`${CARD_PAPERS[paper].theme} text-foreground relative isolate overflow-hidden rounded-sm p-6`}
        >
          <DesignPaper design={{ paper }} />
          <ul className="relative grid grid-cols-2 gap-8 sm:grid-cols-3">
            {marks.map((mark) => (
              <li
                key={mark}
                className="flex flex-col items-center justify-end gap-3 text-center text-sm"
              >
                <DesignMark name={mark} onDark={paper === "cloth"} />
                {CARD_MARKS[mark].label}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  ),
}
