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

/** Uneven corners, so each flake is a lopsided clump rather than a dot. */
function lopsided(index: number): string {
  const corner = (salt: number) => `${20 + scatter(index, salt) * 60}%`
  return `${[7, 8, 9, 10].map(corner).join(" ")} / ${[11, 12, 13, 14].map(corner).join(" ")}`
}

const flakes = Array.from({ length: FLAKES }, (_, index) => {
  const size = 2.5 + scatter(index, 1) * 3.5
  const seconds = 9 + scatter(index, 2) * 9
  return {
    left: `${scatter(index, 3) * 100}%`,
    width: size,
    height: size * (0.55 + scatter(index, 4) * 0.3),
    borderRadius: lopsided(index),
    animationDuration: `${seconds}s`,
    // Negative, so the flakes start spread down the screen.
    animationDelay: `${-scatter(index, 5) * seconds}s`,
    "--snow-drift": `${(scatter(index, 6) - 0.5) * 12}rem`,
    "--snow-spin": `${(scatter(index, 15) - 0.5) * 1440}deg`,
  } as React.CSSProperties
})

interface SnowfallProps {
  /** The reader's date, for stories and tests. */
  today?: Date
}

/**
 * Holiday snow in front of the page, clicks passing through it. It shares its z-index with the
 * header, the footer and menus, so its place in the page decides: after the header, which it
 * falls over, and before the footer, where it lands (`SnowPile`). Menus and sheets open at the
 * end of the body, in front of it. Only transforms move, so the compositor runs it.
 * `SnowToggle` stops it, and reduced motion hides it.
 */
export function Snowfall({ today }: SnowfallProps): React.ReactNode {
  if (useSnow(today) !== "falling") return null
  return (
    <div
      aria-hidden="true"
      data-slot="snowfall"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden print:hidden"
    >
      {flakes.map((style, index) => (
        <span
          key={index}
          style={style}
          className={cn(
            "snowflake absolute -top-2 bg-sky-300 dark:bg-white",
            index >= FLAKES_ON_PHONES && "hidden md:block",
          )}
        />
      ))}
    </div>
  )
}
