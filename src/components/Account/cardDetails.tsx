import React from "react"

import { Avatar, AvatarImage } from "@/components/ui/avatar"
import type { SavedDesign } from "@/collections/ReaderCards/design"
import type { HeldAchievement, MyReading } from "@/plugins/achievements"
import { getInitials } from "@/utilities/getInitials"

import { pinsShown } from "./achievementPins"
import { Pin } from "./AchievementItem"
import { INITIALS_COLORS, type InitialsColorName } from "./cardDesign"
import type { CardPieces } from "./cardPieces"
import { CARD_STATS, type CardStatName, isCounted, statsOf } from "./cardStats"
import { type Choice, Choices } from "./CardSwatches"

/** Whose card it is, and what there is to show on it. */
export interface CardOwner {
  name: string
  image: string | null
  /** Unset while they load or are switched off. */
  reading?: MyReading | null
  achievements?: HeldAchievement[]
  /** The published pins. */
  pieces?: CardPieces
}

type Change = (part: Partial<SavedDesign>) => void

const PICTURE = "picture"

function photoContent(photo: SavedDesign["photo"], { name, image }: CardOwner, change: Change) {
  const initials = (Object.keys(INITIALS_COLORS) as InitialsColorName[]).map((color): Choice => ({
    value: color,
    label: INITIALS_COLORS[color].label,
    swatch: (
      <span
        aria-hidden="true"
        className="font-display absolute inset-0 flex items-center justify-center text-3xl font-bold text-[#f4f1ea]"
        style={{ backgroundColor: INITIALS_COLORS[color].color }}
      >
        {getInitials(name)}
      </span>
    ),
  }))
  const picture: Choice = {
    value: PICTURE,
    label: "Your picture",
    swatch: image ? (
      <Avatar className="absolute inset-0 size-full rounded-none after:hidden">
        <AvatarImage src={image} alt="" referrerPolicy="no-referrer" className="rounded-none" />
      </Avatar>
    ) : null,
  }
  return (
    <Choices
      title="Photo"
      hint={image ? "Your picture, or your initials in a color." : "Your initials, in a color."}
      square
      choices={image ? [picture, ...initials] : initials}
      picked={[photo ?? (image ? PICTURE : "slate")]}
      onPick={(value) =>
        change({ photo: value === PICTURE ? undefined : (value as InitialsColorName) })
      }
    />
  )
}

/** What each total can be changed to. One that's on the card already trades places with it. */
function statContents(picked: SavedDesign["stats"], reading: MyReading, change: Change) {
  const shown = statsOf(picked, reading)
  const choices = (Object.keys(CARD_STATS) as CardStatName[])
    .filter((name) => isCounted(name, reading))
    .map((name): Choice => ({
      value: name,
      label: CARD_STATS[name].label,
      swatch: (
        <span
          aria-hidden="true"
          className="font-display absolute inset-0 flex items-center justify-center text-3xl font-bold tracking-wide"
        >
          {CARD_STATS[name].count(reading)?.toLocaleString("en-US")}
        </span>
      ),
    }))
  return shown.map((current) => ({
    label: `Change ${CARD_STATS[current].label}`,
    content: (
      <Choices
        title="Total"
        choices={choices}
        picked={[current]}
        onPick={(value) => {
          const next = value as CardStatName
          change({
            stats: shown.map((name) => (name === current ? next : name === next ? current : name)),
          })
        }}
      />
    ),
  }))
}

function pinsContent(
  hidden: string[] = [],
  achievements: HeldAchievement[],
  pieces: CardPieces | undefined,
  change: Change,
) {
  const shown = pinsShown(achievements, hidden).map(({ key }) => key)
  return (
    <Choices
      title="Pins"
      hint="Pick the ones on the front. The back lists them all, and new ones you earn go on by themselves."
      many
      square
      choices={achievements.map((achievement) => ({
        value: achievement.key,
        label: achievement.label,
        swatch: (
          <span className="absolute inset-0 flex items-center justify-center">
            <Pin achievement={achievement} pieces={pieces} />
          </span>
        ),
        // One stays, so that the front isn't left with a heading and nothing under it.
        disabled: shown.length === 1 && shown[0] === achievement.key,
      }))}
      picked={shown}
      onPick={(key) =>
        change({
          hiddenPins: achievements
            .map((achievement) => achievement.key)
            .filter((other) => shown.includes(other) === (other === key)),
        })
      }
    />
  )
}

export interface CardDetails {
  photo: React.ReactNode
  /** One for each total on the card, in order. */
  stats: { label: string; content: React.ReactNode }[]
  pins: React.ReactNode
}

/** What a card says about its reader, and what each part can be changed to. */
export const cardDetails = (
  design: SavedDesign | null,
  owner: CardOwner,
  change: Change,
): CardDetails => ({
  photo: photoContent(design?.photo, owner, change),
  stats: owner.reading ? statContents(design?.stats, owner.reading, change) : [],
  pins: owner.achievements?.length
    ? pinsContent(design?.hiddenPins, owner.achievements, owner.pieces, change)
    : null,
})
