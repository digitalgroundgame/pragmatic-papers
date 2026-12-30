import Image from "next/image"
import React from "react"

import type { HeldAchievement } from "@/plugins/achievements"
import { formatLongDate } from "@/utilities/formatDate"
import { cn } from "@/utilities/utils"

import { pinPicture } from "./achievementPins"
import { OVER_WEAR, PRINTED_SMALL } from "./CardLayers"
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

/** An achievement on the card's front: its pin and name, so there's room for many. */
export const AchievementBadge: React.FC<AchievementProps> = ({ achievement, pieces }) => (
  <li className="flex items-center gap-1.5 text-[0.8rem] font-semibold sm:gap-2 sm:text-sm">
    <Pin achievement={achievement} pieces={pieces} className="size-9 sm:size-11" />
    <span className={PRINTED_SMALL}>{achievement.label}</span>
  </li>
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
