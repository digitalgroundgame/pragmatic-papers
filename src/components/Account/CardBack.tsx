import React from "react"

import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"
import type { HeldAchievement } from "@/plugins/achievements"

import { AchievementItem } from "./AchievementItem"
import type { CardDesign } from "./cardLayers"
import { CardShell } from "./CardShell"

/** The picture side of a postcard: the dome at sunset. */
const PostcardPicture: React.FC = () => (
  <div className="relative p-3 pb-0">
    <svg
      viewBox="0 0 800 200"
      preserveAspectRatio="xMidYMax slice"
      className="block h-40 w-full sm:h-48"
      aria-hidden="true"
    >
      <path fill="#e9b872" d="M0 0h800v200H0z" />
      <path fill="#f0cf94" d="M0 84h800v116H0z" />
      <circle cx="400" cy="118" r="78" fill="#f8e6bd" />
      <path
        fill="#d99a5b"
        d="M0 34q70-16 150-4t170-6v10q-90 12-170 6T0 46zM520 52q80-14 150-4t130-8v10q-60 12-130 8t-150 6z"
      />
      <path fill="#7f9a86" d="M0 160q110-34 230-12t190 0t190-6t190 10v48H0z" />
      <path
        fill="#24465a"
        d="M397 30h6v14h-6zM386 44h28v14h-28zM352 104q0-46 48-46t48 46zM346 104h108v8H346zM352 112h96v22h-96zM270 134h260v8H270zM276 142h248v40H276zM256 182h288v8H256zM240 190h320v10H240z"
      />
      <path
        stroke="#f0cf94"
        strokeWidth="5"
        d="M288 148v30M306 148v30M324 148v30M342 148v30M360 148v30M378 148v30M422 148v30M440 148v30M458 148v30M476 148v30M494 148v30M512 148v30M366 116v14M383 116v14M400 116v14M417 116v14M434 116v14"
      />
    </svg>
    <p className="absolute top-6 left-6 max-w-22 font-serif text-xs leading-tight font-bold text-[#2b2414] sm:max-w-none sm:text-xl">
      Greetings from <br />
      The Pragmatic Papers
    </p>
  </div>
)

export interface CardBackProps {
  name: string
  design?: CardDesign
  achievements: HeldAchievement[]
  /** What the reader drew, as an SVG path in a 320 by 64 box. */
  signature?: string
}

/** The other side of the reader's card: their signature, and what each achievement was for. */
export const CardBack: React.FC<CardBackProps> = ({ name, design, achievements, signature }) => (
  <CardShell label="Back of your card" design={design && { ...design, trim: undefined }}>
    {design?.paper === "postcard" ? (
      <PostcardPicture />
    ) : (
      <div
        aria-hidden="true"
        className="relative mt-6 h-14 bg-[linear-gradient(#2a2725,#171514_12%,#23201e_50%,#141211_88%,#2a2725)] sm:h-16"
      />
    )}
    <div className="relative space-y-6 p-6 md:p-8">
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
      <LogomarkIcon className="h-4 w-auto" />
    </div>
  </CardShell>
)
