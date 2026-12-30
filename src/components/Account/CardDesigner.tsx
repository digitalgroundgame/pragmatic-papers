"use client"

import React, { useState } from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { SavedDesign } from "@/collections/ReaderCards/design"
import type { MyCard } from "@/endpoints/readerCard"
import { cn } from "@/utilities/utils"

import type { CardPart, CardParts } from "./cardParts"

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

/** Each part of the card on a tab, one at a time, so the card is still in view above it. */
const Pieces: React.FC<{ parts: CardPart[] }> = ({ parts }) => (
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

export interface CardDesignerProps {
  apiPath: string
  /** The card they saved. */
  card: MyCard
  /** What they've changed since, which the card above shows. */
  draft: MyCard | null
  /** What there is to pick: undefined while it loads, and false when it didn't. */
  parts: CardParts | null | false | undefined
  onUndo: () => void
  onSaved: (card: MyCard) => void
}

/** Where a reader puts their card together, from the published pieces that everyone can use. */
export const CardDesigner: React.FC<CardDesignerProps> = ({
  apiPath,
  card,
  draft,
  parts,
  onUndo,
  onSaved,
}) => {
  const [saving, setSaving] = useState(false)
  // It's about what they tried to save, so it goes away with the next change.
  const [failed, setFailed] = useState<{ draft: MyCard | null; said: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const error = failed?.draft === draft ? failed?.said : null

  const save = async (next: SavedDesign | null, said: string) => {
    setSaving(true)
    setFailed(null)
    const outcome = await send(`${apiPath}/card/mine`, next)
    setSaving(false)
    if (typeof outcome === "string") return setFailed({ draft, said: outcome })
    setDone(said)
    onSaved(outcome)
  }

  return (
    <section aria-labelledby="design-your-card" className={cn("space-y-5", draft && "pb-20")}>
      <h2 id="design-your-card">
        Design your card
        <BetaBadge feature="cardDesigner" />
      </h2>
      {parts === undefined ? (
        <div role="status" aria-label="Loading the pieces">
          <Skeleton className="h-64" />
        </div>
      ) : parts === false ? (
        <p className="text-muted-foreground text-sm">The pieces couldn&apos;t load.</p>
      ) : parts === null ? (
        <p className="text-muted-foreground text-sm">
          There&apos;s nothing to pick from yet. Check back soon.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            Click a part of the card above to change it, or pick from everything here.
          </p>
          <Pieces parts={parts.parts} />
        </>
      )}
      {/* In view while there's something to save, since the card is changed from above too. */}
      <div
        className={cn(
          draft && "bg-background fixed inset-x-0 bottom-0 z-40 border-t px-4",
          !draft && !card.design && !done && "sr-only",
        )}
      >
        <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3 py-4">
          {draft ? (
            <>
              <Button disabled={saving} onClick={() => void save(draft.design, "Saved.")}>
                Save card
              </Button>
              <Button variant="outline" disabled={saving} onClick={onUndo}>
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
            {draft ? null : done}
          </p>
        </div>
      </div>
    </section>
  )
}
