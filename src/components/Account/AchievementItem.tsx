import React from "react"

import { badgeLook } from "@/components/Comments/AuthorBadges"
import type { HeldAchievement } from "@/plugins/achievements"
import { formatLongDate } from "@/utilities/formatDate"
import { cn } from "@/utilities/utils"

import { OVER_WEAR, PRINTED_SMALL } from "./CardLayers"

interface AchievementProps {
  achievement: HeldAchievement
}

const Badge: React.FC<AchievementProps> = ({ achievement: { starter, label } }) => {
  const { icon: Icon, className } = badgeLook({ key: starter, label })
  return (
    <span
      className={cn(
        "bg-background flex size-9 shrink-0 items-center justify-center rounded-full border",
        OVER_WEAR,
      )}
    >
      <Icon aria-hidden="true" className={cn("size-5", className)} />
    </span>
  )
}

/** An achievement on the card's front: its badge and name, so there's room for many. */
export const AchievementBadge: React.FC<AchievementProps> = ({ achievement }) => (
  <li className="flex items-center gap-2 text-sm font-semibold">
    <Badge achievement={achievement} />
    <span className={PRINTED_SMALL}>{achievement.label}</span>
  </li>
)

/** An achievement on the card's back, with what it was for. */
export const AchievementItem: React.FC<AchievementProps> = ({ achievement }) => {
  const { label, description, earnedAt } = achievement
  return (
    <li className="flex gap-3 text-sm">
      <Badge achievement={achievement} />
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
