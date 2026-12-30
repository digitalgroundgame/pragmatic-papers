import Image from "next/image"
import React from "react"

import type { HeldAchievement } from "@/plugins/achievements"
import { formatLongDate } from "@/utilities/formatDate"
import { cn } from "@/utilities/utils"

import { pinPicture } from "./achievementPins"
import { OVER_WEAR, PRINTED_SMALL, UNEVEN_INK } from "./CardLayers"
import type { CardPieces } from "./cardPieces"

interface AchievementProps {
  achievement: HeldAchievement
  pieces?: CardPieces
}

/** Pinned on when it was earned, so it's over the card's wear. */
const Pin: React.FC<AchievementProps & { className?: string }> = ({
  achievement: { starter },
  pieces,
  className,
}) => (
  <Image
    src={pinPicture(starter, pieces)}
    width={132}
    height={132}
    alt=""
    unoptimized
    className={cn("mb-0! size-11 shrink-0", OVER_WEAR, className)}
  />
)

/** How many pins fit on a phone's one row, beside the turn button. */
const PHONE_PINS = 5

interface RowProps {
  achievements: HeldAchievement[]
  pieces?: CardPieces
}

/**
 * The front's achievements, each a pin and its name. A phone has one row of pins alone, and the
 * card's back names them all. Screen readers get every name here too.
 */
export const AchievementRow: React.FC<RowProps> = ({ achievements, pieces }) => (
  <ul className={cn("flex flex-wrap gap-x-1.5 gap-y-3 sm:gap-x-6", UNEVEN_INK)}>
    {achievements.map((achievement, at) => (
      <li
        key={achievement.key}
        className={cn(
          "flex items-center gap-2 text-sm font-semibold",
          at >= PHONE_PINS && "max-sm:sr-only",
        )}
      >
        <Pin achievement={achievement} pieces={pieces} className="size-9 sm:size-11" />
        <span className={cn(PRINTED_SMALL, "max-sm:sr-only")}>{achievement.label}</span>
      </li>
    ))}
    {/* Room for the button, which `CardShell` places: a line of its own if need be. */}
    <li aria-hidden="true" className="ml-auto h-5 w-15" />
  </ul>
)

/** An achievement on the card's back, with what it was for. */
export const AchievementItem: React.FC<AchievementProps> = ({ achievement, pieces }) => {
  const { label, description, earnedAt } = achievement
  return (
    <li className="flex gap-3 text-sm">
      <Pin achievement={achievement} pieces={pieces} />
      <div className={PRINTED_SMALL}>
        <p className="font-semibold">{label}</p>
        <p className="text-muted-foreground">
          {description}
          {earnedAt ? ` Earned ${formatLongDate(earnedAt)}.` : null}
        </p>
      </div>
    </li>
  )
}
