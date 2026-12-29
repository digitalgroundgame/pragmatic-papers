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
  inkOf,
  markOf,
  type MarkSpot,
  markWidth,
  paperOf,
  placeMarks,
  trimOf,
} from "./cardDesign"
import { CardPhoto } from "./CardPhoto"
import { CardShell } from "./CardShell"

const monthAndYear = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

const Stats: React.FC<{ reading: MyReading | undefined; className?: string }> = ({
  reading,
  className,
}) => {
  const stats: [count: number | undefined, one: string, many: string][] = [
    [reading?.articlesRead, "article read", "articles read"],
    ...(reading?.volumesRead === null
      ? []
      : [
          [reading?.volumesRead, "volume read", "volumes read"] as [
            number | undefined,
            string,
            string,
          ],
        ]),
    [reading?.daysVisited, "day visited", "days visited"],
  ]
  return (
    <dl className={cn("grid grid-cols-3 gap-4", UNEVEN_INK)}>
      {stats.map(([count, one, many]) => (
        <div key={many} className="flex flex-col-reverse justify-end gap-1">
          <dt className={cn("text-muted-foreground text-sm", PRINTED_SMALL)}>
            {count === 1 ? one : many}
          </dt>
          <dd
            className={cn(
              "font-display text-5xl leading-none font-bold tracking-wide md:text-6xl",
              className,
            )}
          >
            {count === undefined ? (
              <Skeleton className="h-[1em] w-12" />
            ) : (
              <span className={PRINTED}>{count.toLocaleString("en-US")}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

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
 * Marks never make the card taller. Dark ink and embossing go under a long name. One that would run
 * under a sticker or wax, or off the card, takes up to two lines at half the size, as tall as one.
 */
function fitName(name: string, design: CardDesign | undefined) {
  const reach = (spot: MarkSpot) => {
    const mark = placeMarks(design?.marks).find((placed) => placed.spot === spot)
    if (!mark || !design) return 0
    // White ink is the color of the print on a dark card, so words can't be read over it.
    const covers =
      ["stuck", "wax"].includes(markOf(mark.name).kind) || inkOf(design, mark.name) === "white"
    if (!covers) return 0
    // Measured from the card's 32px padding.
    return mark.right + markWidth(mark.name) - 32
  }
  const top = reach("top")
  const wide = Math.max(top, reach("beside"))
  return {
    size: {
      // A step rather than a slope: large if the line has room for it, and half if it hasn't.
      "--name-size": `clamp(1.875rem, calc((100cqw - ${nameWidth(name).toFixed(2)} * 3.75rem) * 999), 3.75rem)`,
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
  const design = shown ?? CARD_BACKGROUND_LOOKS[background].special?.design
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
                  <span className={PRINTED_SMALL}>{role ?? "Reader"}</span>
                  <BetaBadge feature="sso" />
                </p>
              </div>
              <div
                className="flex items-center gap-4 sm:pr-(--name-room) md:pr-(--name-room-wide)"
                style={room}
              >
                <CardPhoto name={name} image={image} design={design} />
                <div className="@container min-w-0 grow space-y-2">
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
                </div>
              </div>
              {design ? <DesignMarks design={design} /> : null}
              {reading === null ? null : <Stats reading={reading} className={totals} />}
            </div>
            {held || (achievements === null && !email) ? (
              <div
                className={cn(
                  "relative space-y-4 p-6 md:px-(--card-padding,2rem)",
                  design ? null : "bg-muted/60 border-t border-dashed",
                )}
              >
                {design ? <DesignDivider design={design} /> : null}
                {held ? (
                  <h2 className="font-sans text-sm font-semibold tracking-normal md:text-sm">
                    <span className={PRINTED_SMALL}>Achievements</span>
                    <BetaBadge feature="achievements" />
                  </h2>
                ) : null}
                {held?.length ? (
                  <ul className={cn("flex flex-wrap gap-x-2 gap-y-3 sm:gap-x-6", UNEVEN_INK)}>
                    {held.map((achievement) => (
                      <AchievementBadge key={achievement.key} achievement={achievement} />
                    ))}
                    {/* Room for the button, which `CardShell` places: a line of its own if need be. */}
                    <li aria-hidden="true" className="ml-auto h-5 w-15" />
                  </ul>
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
            signature={signature}
            turn={<TurnButton ref={backButton} to="front" onClick={() => turnTo(false)} />}
          />
        </div>
      </div>
    </div>
  )
}
