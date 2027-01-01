"use client"

import React, { useEffect, useRef } from "react"

import type { CardDesign } from "@/components/Account/cardDesign"
import { enterCard, PAPER } from "@/components/Account/cardEntrance"
import { floatCard } from "@/components/Account/cardFloat"
import { ReaderCard } from "@/components/Account/ReaderCard"

import type { OwnCard } from "./ownCard"

/**
 * What a card could look like, for a reader who hasn't designed theirs. A mark that they
 * can't use is left off.
 */
export const SAMPLE_DESIGN: CardDesign = {
  paper: "cream-paper",
  perforation: "perforation-pinholes",
  marks: ["embossed-seal", "stamp-night-owl", "ink-well-read"],
}

/**
 * The reader's name, reading and pins on a sample design, coming together as the popup opens and
 * floating once it has.
 */
export function CardPreview({ card }: { card: OwnCard }): React.ReactNode {
  const root = useRef<HTMLDivElement>(null)
  const shadow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let land = (): void => undefined
    const leave = enterCard(root.current!, () => {
      land = floatCard(root.current!, shadow.current!, PAPER)
    })
    return () => {
      leave()
      land()
    }
  }, [])

  return (
    // A picture of the card: nothing on it can be pressed, and the popup's words say what it is.
    <div
      inert
      aria-hidden="true"
      className="flex justify-center max-sm:absolute max-sm:inset-x-4 max-sm:bottom-full max-sm:-mb-2 sm:-mt-28 sm:self-start md:-mt-56 lg:-mt-52 xl:-mt-64 [@media(max-height:600px)]:sm:-mt-20"
    >
      <div
        // As large as on the account page, then shrunk, so that it's laid out as it is there.
        className="relative w-full [zoom:0.8] sm:w-[42rem] sm:shrink-0 sm:[zoom:0.42] md:[zoom:0.5] lg:[zoom:0.72] xl:[zoom:0.8] [&_[data-turn]]:hidden [@media(max-height:600px)]:[zoom:0.6] [@media(max-height:600px)]:sm:[zoom:0.42]"
      >
        <div
          ref={shadow}
          // Hidden until the card is thrown down. Without motion there's nothing to wait for.
          className="absolute inset-x-3 top-10 -bottom-4 rounded-sm bg-black/35 blur-xl motion-safe:opacity-0"
        />
        <div ref={root} className="relative">
          <ReaderCard {...card} design={SAMPLE_DESIGN} onVerifyEmail={() => undefined} />
        </div>
      </div>
    </div>
  )
}
