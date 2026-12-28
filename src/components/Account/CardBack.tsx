import React from "react"

import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"
import type { HeldAchievement } from "@/plugins/achievements"

import { AchievementItem } from "./AchievementItem"
import { CardShell, type CardShellProps } from "./CardShell"

export interface CardBackProps extends Omit<CardShellProps, "back"> {
  name: string
  achievements: HeldAchievement[]
  /** What the reader drew, as an SVG path in a 320 by 64 box; null while they haven't. Left out
   * where cards can't be signed. */
  signature?: string | null
  /** The button that turns the card to its front. */
  turn?: React.ReactNode
}

/** The other side of the reader's card: their signature, and what each achievement was for. */
export const CardBack: React.FC<CardBackProps> = ({
  name,
  background,
  design,
  minHeight,
  achievements,
  signature,
  turn,
}) => (
  <CardShell
    label="Back of your card"
    background={background}
    // The strip would cover part of a trim.
    design={design && { ...design, trim: undefined }}
    minHeight={minHeight}
    back
  >
    <div
      aria-hidden="true"
      className="relative mt-6 -mr-(--card-margin,0px) h-14 bg-[linear-gradient(#2a2725,#171514_12%,#23201e_50%,#141211_88%,#2a2725)] sm:h-16"
    />
    <div className="relative flex grow flex-col gap-6 p-6 md:p-8">
      {signature === undefined ? null : (
        <div className="max-w-md space-y-1.5">
          <div className="relative h-16 bg-[#f7f4ea] bg-[repeating-linear-gradient(135deg,#8aa0a840_0_1px,transparent_1px_7px)] text-[#1b2a4a] shadow-inner">
            {signature ? (
              <svg
                viewBox="0 0 320 64"
                role="img"
                aria-label={`Signed by ${name}`}
                className="h-full"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={signature} />
              </svg>
            ) : (
              <span aria-hidden="true" className="absolute bottom-3 left-4 font-serif text-lg">
                ×
              </span>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
            {signature ? "Signature" : "Not signed yet"}
          </p>
        </div>
      )}
      {achievements.length ? (
        <div className="space-y-4">
          <h2 className="font-sans text-sm font-semibold tracking-normal md:text-sm">
            Achievements
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2">
            {achievements.map((achievement) => (
              <AchievementItem key={achievement.key} achievement={achievement} />
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-auto flex min-h-8 items-center justify-between gap-4">
        <LogomarkIcon className="h-4 w-auto" />
        {turn}
      </div>
    </div>
  </CardShell>
)
