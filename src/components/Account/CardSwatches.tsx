import React, { useId } from "react"

import { cn } from "@/utilities/utils"

import { CARD_INKS, type CardDesign, markOf, perforationOf } from "./cardDesign"
import { DesignPaper } from "./CardLayers"
import type { CardPieces } from "./cardPieces"

const SWATCH =
  "bg-card peer-checked:ring-foreground peer-focus-visible:ring-ring ring-offset-background relative block overflow-hidden rounded-sm border ring-offset-2 peer-checked:ring-2 peer-focus-visible:ring-3"

/** Paper and what's along its edge, at half its size on a card. */
export const PaperSwatch: React.FC<{ design: CardDesign }> = ({ design }) => (
  <span className="absolute top-0 left-0 size-[200%] origin-top-left scale-50">
    <DesignPaper design={design} />
  </span>
)

export const LineSwatch: React.FC<{ design: CardDesign }> = ({ design }) => (
  <>
    <PaperSwatch design={design} />
    <span
      aria-hidden="true"
      className="absolute inset-x-0 top-1/2 h-10 -translate-y-1/2 bg-[length:144px_14px] bg-left bg-repeat-x"
      style={{ backgroundImage: `url(${perforationOf(design)})` }}
    />
  </>
)

export const MarkSwatch: React.FC<{ mark: string; pieces: CardPieces }> = ({ mark, pieces }) => {
  const { image, ink } = markOf(mark, pieces)
  const picture = `url(${image.src})`
  return (
    <span
      aria-hidden="true"
      className={cn("absolute inset-2", ink && "dark:brightness-300")}
      style={
        ink
          ? {
              backgroundColor: CARD_INKS[ink].color,
              mask: `${picture} center / contain no-repeat`,
            }
          : { background: `${picture} center / contain no-repeat` }
      }
    />
  )
}

export interface Choice {
  value: string
  label: string
  swatch?: React.ReactNode
  disabled?: boolean
}

/** Pictures to pick from: one of them, or with `many` any number. */
export const Choices: React.FC<{
  title: string
  hint?: string
  choices: Choice[]
  picked: string[]
  many?: boolean
  square?: boolean
  onPick: (value: string) => void
}> = ({ title, hint, choices, picked, many, square, onPick }) => {
  const id = useId()
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined} className="@container min-w-0">
      <legend className="sr-only">{title}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
      <div
        className={cn(
          "grid gap-3",
          hint && "mt-3",
          square ? "grid-cols-4 @lg:grid-cols-6" : "grid-cols-3 @lg:grid-cols-5",
        )}
      >
        {choices.map(({ value, label, swatch, disabled }) => (
          <label
            key={value}
            className={cn(
              "space-y-1.5 text-sm",
              disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
            )}
          >
            <input
              type={many ? "checkbox" : "radio"}
              name={id}
              value={value}
              checked={picked.includes(value)}
              disabled={disabled}
              className="peer sr-only scroll-mb-28"
              onChange={() => onPick(value)}
            />
            <span className={cn(SWATCH, square ? "aspect-square" : "aspect-3/2")}>{swatch}</span>
            <span className="text-muted-foreground peer-checked:text-foreground block leading-tight wrap-anywhere peer-checked:font-medium">
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
