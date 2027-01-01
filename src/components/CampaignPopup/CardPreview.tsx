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
    // Its margin is room for pieces in flight, which would otherwise make the popup scroll.
    <div
      inert
      aria-hidden="true"
      className="-mx-4 -my-8 flex justify-center overflow-hidden px-4 py-8 md:-mx-20 md:px-20"
    >
      <div
        ref={root}
        // As large as on the account page, then shrunk, so that it's laid out as it is there.
        className="relative w-full [zoom:0.8] sm:w-[42rem] sm:shrink-0 md:[zoom:0.48] lg:[zoom:0.64] xl:[zoom:0.72] [&_[data-turn]]:hidden"
      >
        <ReaderCard {...card} design={SAMPLE_DESIGN} onVerifyEmail={() => undefined} />
      </div>
    </div>
  )
}
