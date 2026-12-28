import React from "react"

import { badgeLook } from "@/components/Comments/AuthorBadges"
import type { HeldAchievement } from "@/plugins/achievements"
import { formatLongDate } from "@/utilities/formatDate"
import { cn } from "@/utilities/utils"

export const AchievementItem: React.FC<{ achievement: HeldAchievement }> = ({
  achievement: { label, description, starter, earnedAt },
}) => {
  const { icon: Icon, className } = badgeLook({ key: starter, label })
  return (
    <li className="flex gap-3 text-sm">
      <span className="bg-background flex size-10 shrink-0 items-center justify-center rounded-full border">
        <Icon aria-hidden="true" className={cn("size-5", className)} />
      </span>
      <div>
        <p className="font-semibold">{label}</p>
        <p className="text-muted-foreground">
          {description}
          {earnedAt ? ` Earned ${formatLongDate(earnedAt)}.` : null}
        </p>
      </div>
    </li>
  )
}
