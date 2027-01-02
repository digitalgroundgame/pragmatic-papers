import React from "react"

import { achievementIcon } from "@/components/achievementIcons"
import { BetaBadge } from "@/components/BetaBadge"
import type { HeldAchievement, NextGoal } from "@/plugins/achievements"
import { cn } from "@/utilities/utils"

import { NextUp } from "./NextUp"

/** What a reader has earned and can earn next, for a site with cards switched off. */
export const Achievements: React.FC<{ held: HeldAchievement[]; goals: NextGoal[] }> = ({
  held,
  goals,
}) => (
  <section className="space-y-8">
    <h2 className="md:text-3xl">
      Achievements
      <BetaBadge feature="achievements" />
    </h2>
    {held.length ? (
      <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {held.map(({ key, label, description, starter }) => {
          const { icon: Icon, className } = achievementIcon(starter)
          return (
            <li key={key} className="flex items-start gap-3">
              <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", className)} />
              <div className="text-sm">
                <p className="font-semibold">{label}</p>
                <p className="text-muted-foreground">{description}</p>
              </div>
            </li>
          )
        })}
      </ul>
    ) : goals.length ? null : (
      <p className="text-muted-foreground text-sm">You haven&apos;t earned any yet.</p>
    )}
    <NextUp goals={goals} nested />
  </section>
)
