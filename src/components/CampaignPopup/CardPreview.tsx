"use client"

import React, { useEffect, useRef } from "react"

import type { OwnCardDesign } from "@/components/Account/cardDesign"
import { enterCard } from "@/components/Account/cardEntrance"
import { ReaderCard } from "@/components/Account/ReaderCard"

import type { OwnCard } from "./ownCard"

/** What a card could look like, for a reader who hasn't designed theirs. */
export const SAMPLE_DESIGN: OwnCardDesign = {
  paper: "cream",
  perforation: "pinholes",
  marks: ["embossedSeal", "nightOwl", "wellRead"],
}

/** The reader's name, reading and pins on a sample design, coming together as the popup opens. */
export function CardPreview({ card }: { card: OwnCard }): React.ReactNode {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => enterCard(root.current!), [])

  return (
    // A picture of the card: nothing on it can be pressed, and the popup's words say what it is.
    <div
      inert
      aria-hidden="true"
      className="flex justify-center max-sm:absolute max-sm:inset-x-4 max-sm:bottom-full max-sm:-mb-2 sm:-mt-28 sm:self-start md:-mt-56 lg:-mt-52 xl:-mt-64 [@media(max-height:600px)]:sm:-mt-20"
    >
      <div
        ref={root}
        // As large as on the account page, then shrunk, so that it's laid out as it is there.
        className="relative w-full [zoom:0.8] drop-shadow-2xl sm:w-[42rem] sm:shrink-0 sm:[zoom:0.42] md:[zoom:0.5] lg:[zoom:0.72] xl:[zoom:0.8] [&_[data-turn]]:hidden [@media(max-height:600px)]:[zoom:0.6] [@media(max-height:600px)]:sm:[zoom:0.42]"
      >
        <ReaderCard {...card} design={SAMPLE_DESIGN} onVerifyEmail={() => undefined} />
      </div>
    </div>
  )
}
