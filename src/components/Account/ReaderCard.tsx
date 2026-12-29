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
  lostCorner,
  markOf,
  type MarkSpot,
  markWidth,
  paperOf,
  placeMarks,
  trimOf,
} from "./cardLayers"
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
  label: string
  onClick: () => void
}> = ({ ref, label, onClick }) => (
  <Button
    ref={ref}
    variant="ghost"
    size="icon"
    aria-label={label}
    title={label}
    className={cn("-m-3 size-11 hover:bg-current/10 hover:text-current", OVER_WEAR)}
    onClick={onClick}
  >
    <RotateCwIcon aria-hidden="true" className="size-5" />
  </Button>
)

/** The narrowest the space beside the photo gets once the name is at its largest, in pixels. */
const NAME_SPACE = 560
const LETTER = 24

/**
 * Marks never make the card taller. Ink and embossing print over a long name, and a name that would
 * run under a sticker or wax, or off the card, takes two lines at half the size, as tall as one.
 */
function fitName(name: string, design: CardDesign | undefined) {
  const reach = (spot: MarkSpot) => {
    const mark = placeMarks(design?.marks).find((placed) => placed.spot === spot)
    if (!mark || !["stuck", "wax"].includes(markOf(mark.name).kind)) return 0
    // Measured from the card's 32px padding.
    return mark.right + markWidth(mark.name) - 32
  }
  const top = reach("top")
  const wide = Math.max(top, reach("beside"))
  return {
    small: name.length * LETTER > NAME_SPACE - wide,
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
  const { small, room } = fitName(name, design)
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
          <CardShell label="Your card" background={background} design={design}>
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
                <div className="min-w-0 space-y-2">
                  <p
                    className={cn(
                      "font-display text-4xl leading-none font-bold tracking-wide wrap-anywhere",
                      small ? "md:min-h-15 md:content-center md:text-3xl" : "md:text-6xl",
                    )}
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
                  <div className="flex flex-wrap items-end justify-between gap-4 sm:flex-nowrap">
                    {/* The padding is what the button moves into, clear of a torn or held corner. */}
                    <ul
                      className={cn(
                        "flex flex-wrap gap-x-2 gap-y-3 sm:gap-x-6 sm:pr-8",
                        UNEVEN_INK,
                      )}
                    >
                      {held.map((achievement) => (
                        <AchievementBadge key={achievement.key} achievement={achievement} />
                      ))}
                    </ul>
                    <div
                      className={cn(
                        "ml-auto",
                        lostCorner(design) && "sm:-translate-x-8",
                        design?.corners && "-translate-x-5",
                      )}
                    >
                      <TurnButton
                        ref={frontButton}
                        label="Turn over"
                        onClick={() => turnTo(true)}
                      />
                    </div>
                  </div>
                ) : null}
                {email && held?.length === 0 ? (
                  <p className={cn("text-muted-foreground text-sm", PRINTED_SMALL)}>
                    The ones you earn go here.
                  </p>
                ) : null}
                {email ? null : (
                  <p className={cn("text-muted-foreground -m-1 p-1 text-sm", PRINTED_SMALL)}>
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
            turn={<TurnButton ref={backButton} label="Turn back" onClick={() => turnTo(false)} />}
          />
        </div>
      </div>
    </div>
  )
}
