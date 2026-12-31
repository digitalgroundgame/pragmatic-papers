import { ArrowUpIcon, XIcon } from "lucide-react"
import React, { useId } from "react"

import { Button } from "@/components/ui/button"
import type { SavedDesign } from "@/collections/ReaderCards/design"

import { CARD_INKS, type CardInkName, markOf, MOST_MARKS } from "./cardDesign"
import { type CardDetails, cardDetails, type CardOwner } from "./cardDetails"
import type { CardPieces, PublishedPiece } from "./cardPieces"
import { type Choice, Choices, LineSwatch, MarkSwatch, PaperSwatch } from "./CardSwatches"

const InkPicker: React.FC<{
  label: string
  picked: CardInkName
  onPick: (ink: CardInkName) => void
}> = ({ label, picked, onPick }) => {
  const name = useId()
  return (
    <fieldset
      aria-label={`Ink for ${label}`}
      className="flex gap-1.5 max-sm:order-last max-sm:basis-full max-sm:pb-1.5"
    >
      {(Object.keys(CARD_INKS) as CardInkName[]).map((ink) => (
        <label key={ink} title={CARD_INKS[ink].label} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            checked={ink === picked}
            aria-label={CARD_INKS[ink].label}
            className="peer sr-only scroll-mb-28"
            onChange={() => onPick(ink)}
          />
          <span
            className="peer-checked:ring-foreground peer-focus-visible:ring-ring ring-offset-background block size-6 rounded-full border ring-offset-2 peer-checked:ring-2 peer-focus-visible:ring-3"
            style={{ backgroundColor: CARD_INKS[ink].color }}
          />
        </label>
      ))}
    </fieldset>
  )
}

/**
 * The marks on the card, in the order they get its spots, and the ink of each that has one. Empty
 * spots have a line too, so that picking a mark doesn't move the ones below it.
 */
const PickedMarks: React.FC<{
  marks: string[]
  inks: SavedDesign["inks"]
  pieces: CardPieces
  onChange: (change: Pick<SavedDesign, "marks" | "inks">) => void
}> = ({ marks, inks, pieces, onChange }) => (
  <ol aria-label="Marks on your card" className="divide-y border-b">
    {marks.map((mark, index) => {
      const { label, ink } = markOf(mark, pieces)
      const others = marks.filter((other) => other !== mark)
      return (
        <li key={mark} className="flex min-h-13 flex-wrap items-center gap-x-4 py-2 text-sm">
          <span className="grow">
            {index + 1}. {label}
          </span>
          {ink ? (
            <InkPicker
              label={label}
              picked={inks?.[mark] ?? ink}
              onPick={(picked) => onChange({ marks, inks: { ...inks, [mark]: picked } })}
            />
          ) : null}
          <span className="flex">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Move ${label} up`}
              disabled={index === 0}
              focusableWhenDisabled
              onClick={() =>
                onChange({
                  marks: [...others.slice(0, index - 1), mark, ...others.slice(index - 1)],
                  inks,
                })
              }
            >
              <ArrowUpIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Take ${label} off`}
              onClick={() => onChange({ marks: others, inks })}
            >
              <XIcon />
            </Button>
          </span>
        </li>
      )
    })}
    {Array.from({ length: MOST_MARKS - marks.length }, (_, empty) => (
      <li
        key={empty}
        className="text-muted-foreground flex min-h-13 items-center py-2 text-sm"
      >{`${marks.length + empty + 1}. Empty`}</li>
    ))}
  </ol>
)

const NONE = ""

export interface CardPart {
  part: "paper" | "trim" | "corners" | "perforation" | "marks"
  title: string
  /** Where it's changed. */
  content: React.ReactNode
}

export interface CardParts {
  parts: CardPart[]
  /** Where one of the marks is changed, or put on. */
  markContent: (index: number) => React.ReactNode
  details: CardDetails
}

/** What there is to pick for each part of a card. Null when there's no paper to put anything on. */
export function cardParts(
  design: SavedDesign | null,
  pieces: CardPieces,
  owner: CardOwner,
  onChange: (design: SavedDesign) => void,
): CardParts | null {
  const keys = (kind: PublishedPiece["kind"]) =>
    Object.keys(pieces).filter((key) => pieces[key]?.kind === kind)
  const papers = keys("paper")
  const paper = design && papers.includes(design.paper) ? design.paper : papers[0]
  if (!paper) return null

  const change = (part: Partial<SavedDesign>) => onChange({ ...design, paper, ...part })
  const named = (key: string, swatch: React.ReactNode): Choice => ({
    value: key,
    label: pieces[key]!.name,
    swatch,
  })
  const none: Choice = {
    value: NONE,
    label: "None",
    swatch: <PaperSwatch design={{ paper, pieces }} />,
  }

  const part = (title: string, kind: "trim" | "corners" | "perforation") => {
    const Swatch = kind === "perforation" ? LineSwatch : PaperSwatch
    const found = keys(kind).map((key) =>
      named(key, <Swatch design={{ paper, [kind]: key, pieces }} />),
    )
    return (
      found.length > 0 && {
        part: kind,
        title,
        content: (
          <Choices
            title={title}
            choices={[none, ...found]}
            picked={[design?.[kind] ?? NONE]}
            onPick={(key) => change({ [kind]: key || undefined })}
          />
        ),
      }
    )
  }

  const marks = design?.marks ?? []
  const allMarks = keys("mark").filter((key) => pieces[key]!.finish && pieces[key]!.size)
  const parts = [
    {
      part: "paper" as const,
      title: "Paper",
      content: (
        <Choices
          title="Paper"
          choices={papers.map((key) => named(key, <PaperSwatch design={{ paper: key, pieces }} />))}
          picked={design ? [paper] : []}
          onPick={(key) => change({ paper: key })}
        />
      ),
    },
    part("Edge", "trim"),
    part("Corners", "corners"),
    part("Perforation", "perforation"),
    allMarks.length > 0 && {
      part: "marks" as const,
      title: "Marks",
      content: (
        <>
          <PickedMarks marks={marks} inks={design?.inks} pieces={pieces} onChange={change} />
          <Choices
            title="Marks"
            hint={`Seals, stamps and stickers, up to ${MOST_MARKS}. A phone has room for the first one only.`}
            many
            square
            choices={allMarks.map((key) => ({
              ...named(key, <MarkSwatch mark={key} pieces={pieces} />),
              disabled: marks.length >= MOST_MARKS && !marks.includes(key),
            }))}
            picked={marks}
            onPick={(key) =>
              change({
                marks: marks.includes(key) ? marks.filter((mark) => mark !== key) : [...marks, key],
              })
            }
          />
        </>
      ),
    },
  ].filter((entry) => entry !== false)

  const markContent = (index: number) => {
    const mark = marks[index]
    const taken = marks.filter((_, other) => other !== index)
    const ink = mark && markOf(mark, pieces).ink
    return (
      <>
        {mark && ink ? (
          <InkPicker
            label={markOf(mark, pieces).label}
            picked={design?.inks?.[mark] ?? ink}
            onPick={(picked) => change({ inks: { ...design?.inks, [mark]: picked } })}
          />
        ) : null}
        <Choices
          title="Mark"
          square
          choices={[
            { value: NONE, label: "None" },
            ...allMarks
              .filter((key) => !taken.includes(key))
              .map((key) => named(key, <MarkSwatch mark={key} pieces={pieces} />)),
          ]}
          picked={[mark ?? NONE]}
          onPick={(key) =>
            change({
              marks: [...marks.slice(0, index), ...(key ? [key] : []), ...marks.slice(index + 1)],
            })
          }
        />
      </>
    )
  }
  return { parts, markContent, details: cardDetails(design, owner, change) }
}
