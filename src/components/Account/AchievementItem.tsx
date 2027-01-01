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
export const Pin: React.FC<AchievementProps & { className?: string }> = ({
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

interface RowProps {
  achievements: HeldAchievement[]
  pieces?: CardPieces
}

/** The front's achievements, each a pin and its name. A phone shows pins alone: the back names them. */
export const AchievementRow: React.FC<RowProps> = ({ achievements, pieces }) => (
  <ul
    className={cn("flex flex-wrap gap-x-1.5 gap-y-3 max-[25rem]:gap-x-0.5 sm:gap-x-6", UNEVEN_INK)}
  >
    {achievements.map((achievement) => (
      <li key={achievement.key} className="flex items-center gap-2 text-sm font-semibold">
        <Pin
          achievement={achievement}
          pieces={pieces}
          className="size-9 max-[25rem]:size-8 sm:size-11"
        />
        <span className={cn(PRINTED_SMALL, "max-sm:sr-only")}>{achievement.label}</span>
      </li>
    ))}
    {/* Room for the button, which `CardShell` places: a line of its own if need be. */}
    <li aria-hidden="true" className="ml-auto h-5 w-5 sm:w-15" />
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
