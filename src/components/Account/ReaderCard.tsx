"use client"

import { RotateCwIcon } from "lucide-react"
import React, { useRef, useState } from "react"
import { flushSync } from "react-dom"

import { BetaBadge } from "@/components/BetaBadge"
import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isCardBackground } from "@/collections/Users/cardBackground"
import type { MyAchievements, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"
import { cn } from "@/utilities/utils"

import { pinsShown } from "./achievementPins"
import { AchievementBadge } from "./AchievementItem"
import { CardBack } from "./CardBack"
import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"
import {
  DesignDivider,
  DesignMarks,
  OVER_WEAR,
  PRINTED,
  PRINTED_LOGO,
  PRINTED_SMALL,
  UNEVEN_INK,
} from "./CardLayers"
import {
  type CardDesign,
  drawable,
  markOf,
  type MarkSpot,
  markWidth,
  paperOf,
  placeMarks,
  trimOf,
} from "./cardDesign"
import type { CardPieces } from "./cardPieces"
import type { HitBoxes } from "./CardHitBoxes"
import { CardPhoto } from "./CardPhoto"
import { CardShell } from "./CardShell"
import { CARD_STATS, type CardStatName, statsOf } from "./cardStats"

const monthAndYear = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

const Stats: React.FC<{
  reading: MyReading | undefined
  names: CardStatName[]
  color?: string
  hitBoxes?: React.ReactNode[]
}> = ({ reading, names, color, hitBoxes }) => (
  <dl className={cn("grid max-w-108 grid-cols-3 gap-4", UNEVEN_INK)}>
    {names.map((name, index) => {
      const { count: countOf, one, many } = CARD_STATS[name]
      const count = reading && countOf(reading)
      return (
        // By place, so a popup stays open while its total is swapped for others.
        <div key={index} className="relative flex w-fit flex-col-reverse justify-end gap-1">
          <dt className={cn("text-muted-foreground text-sm", PRINTED_SMALL)}>
            {count === 1 ? one : many}
          </dt>
          <dd
            className="font-display text-5xl leading-none font-bold tracking-wide md:text-6xl"
            style={{ color }}
          >
            {count === undefined ? (
              <Skeleton className="h-[1em] w-12" />
            ) : (
              <span className={PRINTED}>{count?.toLocaleString("en-US")}</span>
            )}
            {hitBoxes?.[index]}
          </dd>
        </div>
      )
    })}
  </dl>
)

export interface ReaderCardProps {
  account: AccountSummary
  /** Undefined while they load; null while they're switched off, which leaves them off the card. */
  reading: MyReading | null | undefined
  achievements: MyAchievements | null | undefined
  /** Opens the sign-ins in Settings, for a reader with no email address yet. */
  onVerifyEmail: () => void
  /** Shown instead of the background they picked. */
  design?: CardDesign
  startsTurned?: boolean
  /** See `CardBack`. */
  signature?: string | null
  /** The published pieces it can use. The site's own copies stand in for any that's missing. */
  pieces?: CardPieces
  /** Where it's clicked to change it, while it's being designed. */
  hitBoxes?: HitBoxes
}

const TurnButton: React.FC<{
  ref: React.Ref<HTMLButtonElement>
  to: "back" | "front"
  onClick: () => void
}> = ({ ref, to, onClick }) => (
  <Button
    ref={ref}
    variant="ghost"
    aria-label={`Flip to the ${to}`}
    className="h-11 w-19 justify-start gap-2 px-2.5 font-normal hover:bg-current/10 hover:text-current"
    onClick={onClick}
  >
    <RotateCwIcon aria-hidden="true" className={cn("size-5", OVER_WEAR)} />
    {/* Under the wear, so a tear or a leather corner takes the word and leaves the icon. */}
    <span className={PRINTED_SMALL}>Flip</span>
  </Button>
)

/** Letters' widths in FKScreamer with its tracking, in ems, for those that aren't about 0.4. */
const LETTER_WIDTHS: [RegExp, number][] = [
  [/[ .,'’]/, 0.17],
  [/[ijlI-]/, 0.22],
  [/[ft1]/, 0.29],
  [/[rsvxyz]/, 0.365],
  [/[mwMW]/, 0.56],
  // Other scripts fall back to a font with wider letters.
  [/[^\u0000-\u024f]/, 1],
]

const nameWidth = (name: string) =>
  [...name].reduce(
    (width, letter) =>
      width + (LETTER_WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? 0.405),
    0,
  )

/**
 * Marks never make the card taller. A name runs over ink and embossing, up to a sticker or wax or the
 * end of the card, and shrinks only as much as it takes to fit there on a line. At half size it takes
 * two lines instead, as tall as one.
 */
function fitName(name: string, design: CardDesign | undefined) {
  const reach = (spot: MarkSpot) => {
    const mark = placeMarks(design?.marks, design?.pieces).find((placed) => placed.spot === spot)
    if (!mark || !["stuck", "wax"].includes(markOf(mark.name, design?.pieces).kind)) return 0
    // Measured from the card's 32px padding.
    return mark.right + markWidth(mark.name, design?.pieces) - 32
  }
  const top = reach("top")
  const wide = Math.max(top, reach("beside"))
  return {
    size: {
      "--name-size": `clamp(1.875rem, calc(100cqw / ${nameWidth(name).toFixed(2)}), 3.75rem)`,
    } as React.CSSProperties,
    room: { "--name-room": `${top}px`, "--name-room-wide": `${wide}px` } as React.CSSProperties,
  }
}

/** The signed-in reader's card: who they are, what they've read and what they've earned. */
export const ReaderCard: React.FC<ReaderCardProps> = ({
  account,
  reading,
  achievements,
  onVerifyEmail,
  design: shown,
  startsTurned = false,
  signature,
  pieces,
  hitBoxes,
}) => {
  const [turned, setTurned] = useState(startsTurned)
  const frontButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  // Each side has its own button, so focus follows to the side that's showing.
  const turnTo = (back: boolean) => {
    flushSync(() => setTurned(back))
    ;(back ? backButton : frontButton).current?.focus({ preventScroll: true })
  }
  const { name, image, joinedAt, role, email, settings } = account
  const background = isCardBackground(settings.cardBackground) ? settings.cardBackground : "plain"
  const picked = shown ?? CARD_BACKGROUND_LOOKS[background].special?.design
  const design = picked && drawable({ ...picked, pieces })
  const totals = design && paperOf(design).theme === "dark" ? trimOf(design)?.totals : undefined
  const { size, room } = fitName(name, design)
  const held = achievements?.achievements
  return (
    <div className="perspective-[2400px]">
      <div
        className={cn(
          "relative transition-transform duration-700 ease-in-out transform-3d motion-reduce:transition-none",
          turned && "rotate-y-180",
        )}
      >
        <div inert={turned} aria-hidden={turned} className="flow-root backface-hidden">
          <CardShell
            label="Your card"
            background={background}
            design={design}
            over={hitBoxes?.card}
            turn={
              held?.length ? (
                <TurnButton ref={frontButton} to="back" onClick={() => turnTo(true)} />
              ) : null
            }
          >
            <div className="relative space-y-8 p-6 md:px-(--card-padding,2rem) md:py-8">
              <div
                className={cn(
                  "flex items-center justify-between gap-4",
                  design?.corners && "max-sm:px-3",
                )}
              >
                <LogomarkIcon className={cn("h-4 w-auto sm:h-5", PRINTED_LOGO)} />
                <p className="flex items-center font-serif text-xs font-bold tracking-widest whitespace-nowrap uppercase">
                  <span className="relative">
                    <span className={PRINTED_SMALL}>{role ?? "Reader"}</span>
                    {hitBoxes?.role}
                  </span>
                  <BetaBadge feature="sso" />
                </p>
              </div>
              <div
                className="flex items-center gap-4 sm:pr-(--name-room) md:pr-(--name-room-wide)"
                style={room}
              >
                <div className="relative shrink-0">
                  <CardPhoto name={name} image={image} design={design} />
                  {hitBoxes?.photo}
                </div>
                <div className="@container min-w-0 grow">
                  <div className="relative flex w-fit max-w-full flex-col gap-2">
                    <p
                      className="font-display text-4xl leading-none font-bold tracking-wide wrap-anywhere md:min-h-15 md:content-center md:text-(length:--name-size)"
                      style={size}
                    >
                      <span className={PRINTED}>{name}</span>
                    </p>
                    {joinedAt ? (
                      <p className={cn("text-muted-foreground text-sm", PRINTED_SMALL)}>
                        Since {monthAndYear(joinedAt)}
                      </p>
                    ) : null}
                    {hitBoxes?.name}
                  </div>
                </div>
              </div>
              {design ? <DesignMarks design={design} /> : null}
              {hitBoxes?.marks}
              {reading === null ? null : (
                <Stats
                  reading={reading}
                  names={statsOf(design?.stats, reading)}
                  color={totals}
                  hitBoxes={hitBoxes?.stats}
                />
              )}
            </div>
            {held || (achievements === null && !email) ? (
              <div
                className={cn(
                  "relative space-y-4 p-6 md:px-(--card-padding,2rem)",
                  design ? null : "bg-muted/60 border-t border-dashed",
                )}
              >
                {design ? <DesignDivider design={design} /> : null}
                {hitBoxes?.line}
                {held ? (
                  <h2 className="font-sans text-sm font-semibold tracking-normal md:text-sm">
                    <span className={PRINTED_SMALL}>Achievements</span>
                    <BetaBadge feature="achievements" />
                  </h2>
                ) : null}
                {held?.length ? (
                  <div className="relative">
                    <ul className={cn("flex flex-wrap gap-x-2 gap-y-3 sm:gap-x-6", UNEVEN_INK)}>
                      {pinsShown(held, design?.hiddenPins).map((achievement) => (
                        <AchievementBadge
                          key={achievement.key}
                          achievement={achievement}
                          pieces={pieces}
                        />
                      ))}
                      {/* Room for the button, which `CardShell` places: a line of its own if need be. */}
                      <li aria-hidden="true" className="ml-auto h-5 w-15" />
                    </ul>
                    {hitBoxes?.pins}
                  </div>
                ) : null}
                {email && held?.length === 0 ? (
                  <p className={cn("text-muted-foreground text-sm", PRINTED_SMALL)}>
                    The ones you earn go here.
                  </p>
                ) : null}
                {email ? null : (
                  <p className={cn("text-muted-foreground -m-1 p-1 pr-16 text-sm", PRINTED_SMALL)}>
                    Verify your email
                    {held ? ` to earn ${held.length ? "another" : "your first"}` : null}: connect
                    Google or Discord in{" "}
                    <Button
                      variant="link"
                      className="text-foreground h-auto p-0 underline"
                      onClick={onVerifyEmail}
                    >
                      Settings
                    </Button>
                    .
                  </p>
                )}
              </div>
            ) : null}
          </CardShell>
        </div>
        {/* It fills the front's box, so both sides are one size at any width. */}
        <div
          inert={!turned}
          aria-hidden={!turned}
          className="absolute inset-0 flow-root rotate-y-180 backface-hidden"
        >
          <CardBack
            name={name}
            background={background}
            design={design}
            achievements={held ?? []}
            pieces={pieces}
            signature={signature}
            turn={<TurnButton ref={backButton} to="front" onClick={() => turnTo(false)} />}
          />
        </div>
      </div>
    </div>
  )
}
