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

/** One stretch of the pile's top, repeated across the page, so it ends as high as it starts. */
const DRIFT =
  "M0 15C7 15 10 10 17 10C29 10 34 11 46 11C61 11 67 4 82 4C97 4 103 15 118 15C128 15 132 11 142 11C148 11 150 19 156 19C172 19 179 12 195 12C216 12 225 21 246 21C259 21 264 15 277 15C287 15 291 20 301 20C311 20 314 15 324 15C341 15 348 24 365 24C372 24 375 20 382 20C389 20 392 26 399 26C421 26 429 18 451 18C464 18 468 20 481 20C490 20 493 15 502 15C513 15 518 15 529 15C546 15 552 8 569 8C582 8 586 15 599 15C605 15 607 10 613 10C624 10 628 17 639 17C659 17 667 11 687 11C707 11 715 15 735 15C749 15 754 8 768 8C776 8 779 15 787 15C798 15 802 10 813 10C827 10 833 22 847 22C856 22 859 17 868 17C874 17 877 25 883 25C895 25 899 18 911 18C932 18 940 24 961 24C972 24 976 19 986 19C996 19 1000 20 1011 20C1034 20 1043 13 1066 13C1079 13 1084 21 1097 21C1115 21 1123 15 1141 15C1166 15 1175 15 1200 15V36H0Z"

/**
 * Under a page that fills the screen, the pile overlaps it further than the snow's lowest dip, so
 * the page's own color shows behind the uneven top and not the body's.
 */
function SnowPile(): React.ReactNode {
  return (
    <svg
      aria-hidden="true"
      data-slot="snow-pile"
      className="pointer-events-none relative z-50 -mt-2 h-9 w-full shrink-0 text-sky-100 drop-shadow-[0_-1px_0_var(--color-sky-300)] motion-reduce:hidden dark:text-white dark:drop-shadow-none print:hidden [main:has(>[data-fill-main])~&]:-mt-7"
    >
      <pattern id="snow-drift" width="1200" height="36" patternUnits="userSpaceOnUse">
        <path d={DRIFT} fill="currentColor" />
      </pattern>
      <rect width="100%" height="100%" fill="url(#snow-drift)" />
    </svg>
  )
}

interface SnowfallProps {
  /** The reader's date, for stories and tests. */
  today?: Date
}

/**
 * Holiday snow in front of the page, clicks passing through it, and the pile it lands in, which
 * is the last thing on the page. They share the header's z-index and come after it in the page,
 * so the flakes fall over the header but behind the pile, and menus and sheets, which open at the
 * end of the body, cover both. Only transforms move, so the compositor runs it. `SnowToggle`
 * stops it, and reduced motion hides it.
 */
export function Snowfall({ today }: SnowfallProps): React.ReactNode {
  if (useSnow(today) !== "falling") return null
  return (
    <>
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
      <SnowPile />
    </>
  )
}
