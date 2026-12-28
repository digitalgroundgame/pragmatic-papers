"use client"

import { Button } from "@payloadcms/ui/elements/Button"
import { CheckIcon } from "lucide-react"
import { useState } from "react"

import { formatLongDate } from "@/utilities/formatDate"

import { type SuggestionReason, reasonLabels } from "../reasons"
import type { SuggestionView } from "../view"
import { RaiseForm } from "./SuggestionForms"
import { SuggestionCard, SuggestionThread } from "./SuggestionCard"
import type { Sent } from "./useSend"

import "./Suggestions.css"

export interface SuggestionListProps {
  /** Whether the user is an editor, who closes suggestions; its writers answer them. */
  canManage: boolean
  /** Newest first. */
  suggestions: SuggestionView[]
  onSuggestion: (reasons: SuggestionReason[], note: string) => Sent
  onMessage: (id: number, body: string) => Sent
  onFixed: (id: number) => Sent
}

/** Closed suggestions, a line each until opened. */
function FixedSuggestions({ suggestions }: { suggestions: SuggestionView[] }): React.ReactNode {
  return (
    <details className="suggestion__fixed">
      <summary>{suggestions.length} fixed</summary>
      {suggestions.map((suggestion) => (
        <details key={suggestion.id} className="suggestion__card">
          <summary>
            <CheckIcon aria-hidden="true" size={12} /> {reasonLabels(suggestion.reasons).join(", ")}
            {suggestion.fixedAt && (
              <span className="suggestion__by">, fixed {formatLongDate(suggestion.fixedAt)}</span>
            )}
          </summary>
          <SuggestionThread suggestion={suggestion} />
        </details>
      ))}
    </details>
  )
}

/** An article's suggestions: open ones in full, fixed ones folded away, and the form to raise another. */
export function SuggestionList({
  canManage,
  suggestions,
  onSuggestion,
  onMessage,
  onFixed,
}: SuggestionListProps): React.ReactNode {
  const [raising, setRaising] = useState(false)
  const open = suggestions.filter(({ status }) => status === "open")
  const fixed = suggestions.filter(({ status }) => status === "fixed")

  return (
    <section className="suggestion" aria-label="Suggestions">
      {suggestions.length > 0 && (
        // Focusable, so the keyboard can scroll it.
        <div className="suggestion__list" role="group" aria-label="Requests" tabIndex={0}>
          {open.map((suggestion) => (
            <SuggestionCard
              key={suggestion.id}
              suggestion={suggestion}
              canManage={canManage}
              onMessage={(body) => onMessage(suggestion.id, body)}
              onFixed={() => onFixed(suggestion.id)}
            />
          ))}
          {fixed.length > 0 && <FixedSuggestions suggestions={fixed} />}
        </div>
      )}
      {raising ? (
        <RaiseForm
          canManage={canManage}
          onSuggestion={onSuggestion}
          onClose={() => setRaising(false)}
        />
      ) : (
        <Button
          size="small"
          buttonStyle="secondary"
          margin={false}
          onClick={() => setRaising(true)}
        >
          {canManage ? "Suggest a change" : "Ask for help"}
        </Button>
      )}
    </section>
  )
}
