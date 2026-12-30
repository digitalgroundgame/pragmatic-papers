"use client"

import { ArrowUpIcon, XIcon } from "lucide-react"
import React, { useId, useState } from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { SavedDesign } from "@/collections/ReaderCards/design"
import type { MyCard } from "@/endpoints/readerCard"
import { cn } from "@/utilities/utils"

import { CARD_INKS, type CardInkName, markOf, MOST_MARKS } from "./cardDesign"
import type { CardPieces, PublishedPiece } from "./cardPieces"
import { type Choice, Choices, LineSwatch, MarkSwatch, PaperSwatch } from "./CardSwatches"
import { useOwn } from "./useOwn"

/** The card as it now stands, or what to tell the reader. */
async function send(url: string, design: SavedDesign | null): Promise<MyCard | string> {
  const failed = "Your card didn't save. Try again."
  const response = await fetch(url, {
    method: design ? "PUT" : "DELETE",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: design && JSON.stringify(design),
  }).catch(() => null)
  const body = (await response?.json().catch(() => null)) as (MyCard & { message?: string }) | null
  return response?.ok && body ? body : (body?.message ?? failed)
}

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

/** Every piece a card can have. Each change shows on the card above, and saves with the button. */
const Pieces: React.FC<{
  design: SavedDesign | null
  pieces: CardPieces
  onChange: (design: SavedDesign) => void
}> = ({ design, pieces, onChange }) => {
  const keys = (kind: PublishedPiece["kind"]) =>
    Object.keys(pieces).filter((key) => pieces[key]?.kind === kind)
  const papers = keys("paper")
  const paper = design && papers.includes(design.paper) ? design.paper : papers[0]
  if (!paper) {
    return (
      <p className="text-muted-foreground text-sm">
        There&apos;s nothing to pick from yet. Check back soon.
      </p>
    )
  }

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
  // One kind at a time, so the card is still in view above what's being picked.
  const parts = [
    {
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
  return (
    <Tabs defaultValue="Paper" className="space-y-5">
      <TabsList aria-label="Parts of the card" className="gap-4 sm:gap-6">
        {parts.map(({ title }) => (
          <TabsTrigger key={title} value={title}>
            {title}
          </TabsTrigger>
        ))}
      </TabsList>
      {parts.map(({ title, content }) => (
        <TabsContent key={title} value={title} className="space-y-5">
          {content}
        </TabsContent>
      ))}
    </Tabs>
  )
}

export interface CardDesignerProps {
  apiPath: string
  /** The card they saved. */
  card: MyCard
  /** What they've changed since, which the card above shows. */
  draft: MyCard | null
  onDraft: (draft: MyCard | null) => void
  onSaved: (card: MyCard) => void
}

/** Where a reader puts their card together, from the published pieces that everyone can use. */
export const CardDesigner: React.FC<CardDesignerProps> = ({
  apiPath,
  card,
  draft,
  onDraft,
  onSaved,
}) => {
  const pieces = useOwn<CardPieces>(`${apiPath}/card/pieces`)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const { design } = draft ?? card

  const save = async (next: SavedDesign | null, said: string) => {
    setSaving(true)
    setError(null)
    const outcome = await send(`${apiPath}/card/mine`, next)
    setSaving(false)
    if (typeof outcome === "string") return setError(outcome)
    setDone(said)
    onSaved(outcome)
  }
  const show = (next: MyCard | null) => {
    setError(null)
    setDone(null)
    onDraft(next)
  }

  return (
    <section aria-labelledby="design-your-card" className="space-y-5">
      <h2 id="design-your-card">
        Design your card
        <BetaBadge feature="cardDesigner" />
      </h2>
      {pieces === undefined ? (
        <div role="status" aria-label="Loading the pieces">
          <Skeleton className="h-64" />
        </div>
      ) : pieces === null ? (
        <p className="text-muted-foreground text-sm">The pieces couldn&apos;t load.</p>
      ) : (
        <Pieces
          design={design}
          pieces={pieces}
          onChange={(changed) => show({ design: changed, pieces })}
        />
      )}
      <div
        className={cn(
          "bg-background sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t py-4",
          !draft && !card.design && !done && !error && "sr-only",
        )}
      >
        {draft ? (
          <>
            <Button disabled={saving} onClick={() => void save(draft.design, "Saved.")}>
              Save card
            </Button>
            <Button variant="outline" disabled={saving} onClick={() => show(null)}>
              Undo changes
            </Button>
          </>
        ) : card.design ? (
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => void save(null, "Your card is back to its background.")}
          >
            Use a background instead
          </Button>
        ) : null}
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <p role="status" className="text-muted-foreground text-sm empty:hidden">
          {done}
        </p>
      </div>
    </section>
  )
}
