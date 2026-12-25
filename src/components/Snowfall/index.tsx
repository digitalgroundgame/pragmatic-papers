"use client"

import React from "react"

import { cn } from "@/utilities/utils"

import { useSnow } from "./snow"

const FLAKES = 40
const FLAKES_ON_PHONES = 20

/** A fraction from 0 to 1 that looks random but is the same on every render. */
function scatter(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

const flakes = Array.from({ length: FLAKES }, (_, index) => {
  const size = 3 + scatter(index, 1) * 5
  const seconds = 14 + scatter(index, 2) * 14
  return {
    left: `${scatter(index, 3) * 100}%`,
    width: size,
    height: size,
    opacity: 0.4 + scatter(index, 4) * 0.6,
    animationDuration: `${seconds}s`,
    // Negative, so the flakes start spread down the screen.
    animationDelay: `${-scatter(index, 5) * seconds}s`,
    "--snow-drift": `${(scatter(index, 6) - 0.5) * 12}rem`,
  } as React.CSSProperties
})

interface SnowfallProps {
  /** The reader's date, for stories and tests. */
  today?: Date
}

/**
 * Holiday snow behind the page. The negative z-index keeps it above the body's background and
 * under everything else, so it never covers text. Only transforms move, so the compositor
 * runs it. `SnowToggle` stops it, and reduced motion hides it.
 */
export function Snowfall({ today }: SnowfallProps): React.ReactNode {
  if (useSnow(today) !== "falling") return null
  return (
    <div
      aria-hidden="true"
      data-slot="snowfall"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden motion-reduce:hidden print:hidden"
    >
      {flakes.map((style, index) => (
        <span
          key={index}
          style={style}
          className={cn(
            "snowflake absolute -top-2 rounded-full bg-sky-300 dark:bg-white/70",
            index >= FLAKES_ON_PHONES && "hidden md:block",
          )}
        />
      ))}
    </div>
  )
}
