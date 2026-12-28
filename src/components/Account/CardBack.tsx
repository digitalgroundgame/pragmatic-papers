import React from "react"

import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"
import type { HeldAchievement } from "@/plugins/achievements"
import { cn } from "@/utilities/utils"

import { AchievementItem } from "./AchievementItem"
import { MagneticStrip, OVER_WEAR, PRINTED_LOGO, PRINTED_SMALL, UNEVEN_INK } from "./CardLayers"
import { lostCorner } from "./cardLayers"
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
  achievements,
  signature,
  turn,
}) => (
  <CardShell
    label="Back of your card"
    background={background}
    // The strip would cover part of a trim.
    design={design && { ...design, trim: undefined }}
    back
  >
    <MagneticStrip
      design={design}
      className="mt-4 -mr-(--card-margin,0px) h-12 shrink-0 sm:mt-6 sm:h-16"
    />
    <div className="relative flex min-h-0 grow flex-col gap-4 p-6 md:gap-5 md:p-8 md:pt-6">
      {signature === undefined ? null : (
        <div className="max-w-md shrink-0 space-y-1">
          {/* A label, so the wear stops at it, and at what's signed on it. */}
          <div className="relative z-6 h-12 bg-[#f7f4ea] bg-[repeating-linear-gradient(135deg,#8aa0a840_0_1px,transparent_1px_7px)] text-[#1b2a4a] shadow-inner">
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
          <p className={cn("text-muted-foreground text-xs", PRINTED_SMALL)}>
            {signature ? "Signature" : "Not signed yet"}
          </p>
        </div>
      )}
      {achievements.length ? (
        // A long list scrolls, since the back can't be taller than the front.
        <div
          role="group"
          aria-label="Achievements"
          tabIndex={0}
          className={cn(
            "min-h-0 space-y-3 overflow-y-auto [mask-image:linear-gradient(#000_calc(100%-1rem),#0000)] pb-4",
            OVER_WEAR,
          )}
        >
          <h2 className="font-sans text-sm font-semibold tracking-normal md:text-sm">
            <span className={PRINTED_SMALL}>Achievements</span>
          </h2>
          <ul className={cn("grid gap-4 sm:grid-cols-2 sm:gap-x-6", UNEVEN_INK)}>
            {achievements.map((achievement) => (
              <AchievementItem key={achievement.key} achievement={achievement} />
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-auto flex min-h-8 shrink-0 items-center justify-between gap-4">
        <LogomarkIcon
          className={cn("h-4 w-auto", PRINTED_LOGO, lostCorner(design) && "sm:ml-10")}
        />
        {turn}
      </div>
    </div>
  </CardShell>
)
