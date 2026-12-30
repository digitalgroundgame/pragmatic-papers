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

interface BadgeProps extends AchievementProps {
  /** On a phone: whether it's there at all, and whether its name is. Screen readers get both. */
  phone?: "named" | "pin" | "hidden"
}

/** An achievement on the card's front: its pin and name, so there's room for many. */
export const AchievementBadge: React.FC<BadgeProps> = ({
  achievement,
  pieces,
  phone = "named",
}) => (
  <li
    className={cn(
      "flex items-center gap-1.5 text-[0.8rem] font-semibold sm:gap-2 sm:text-sm",
      phone === "hidden" && "max-sm:sr-only",
    )}
  >
    <Pin achievement={achievement} pieces={pieces} className="size-9 sm:size-11" />
    <span className={cn(PRINTED_SMALL, phone !== "named" && "max-sm:sr-only")}>
      {achievement.label}
    </span>
  </li>
)

/** What fits beside the turn button on a phone, in names and in pins. */
const PHONE_NAMES = 2
const PHONE_PINS = 5

interface RowProps {
  achievements: HeldAchievement[]
  pieces?: CardPieces
}

/** The front's achievements. A phone keeps them to one row, and the card's back names them all. */
export const AchievementRow: React.FC<RowProps> = ({ achievements, pieces }) => {
  const count = achievements.length
  // The count of those left out takes a pin's place.
  const pins = count > PHONE_PINS ? PHONE_PINS - 1 : count
  return (
    <ul className={cn("flex flex-wrap gap-x-1.5 gap-y-3 sm:gap-x-6", UNEVEN_INK)}>
      {achievements.map((achievement, at) => (
        <AchievementBadge
          key={achievement.key}
          achievement={achievement}
          pieces={pieces}
          phone={at >= pins ? "hidden" : count > PHONE_NAMES ? "pin" : "named"}
        />
      ))}
      {count > pins ? (
        <li aria-hidden="true" className="self-center text-sm font-semibold sm:hidden">
          <span className={PRINTED_SMALL}>+{count - pins}</span>
        </li>
      ) : null}
      {/* Room for the button, which `CardShell` places: a line of its own if need be. */}
      <li aria-hidden="true" className="ml-auto h-5 w-15" />
    </ul>
  )
}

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
