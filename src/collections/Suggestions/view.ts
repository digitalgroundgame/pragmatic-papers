import type { Suggestion } from "@/payload-types"

import { type SuggestionPerson, suggestionPerson } from "./people"
import type { SuggestionMessageKind, SuggestionReason } from "./reasons"

export interface SuggestionMessage {
  kind: SuggestionMessageKind
  body?: string | null
  by: SuggestionPerson | null
  /** ISO date-time. */
  at: string
}

/** A suggestion as the article's sidebar shows it. */
export interface SuggestionView {
  id: number
  status: Suggestion["status"]
  waitingOn: Suggestion["waitingOn"]
  reasons: SuggestionReason[]
  note?: string | null
  /** ISO date-time it was raised. */
  createdAt: string
  /** Null once their account is gone. */
  suggestedBy: SuggestionPerson | null
  /** ISO date-time an editor closed it. */
  fixedAt?: string | null
  messages: SuggestionMessage[]
}

/** The view of a suggestion whose people were populated with `SUGGESTION_PERSON_FIELDS`. */
export const suggestionView = (suggestion: Omit<Suggestion, "article">): SuggestionView => ({
  id: suggestion.id,
  status: suggestion.status,
  waitingOn: suggestion.waitingOn,
  reasons: suggestion.reasons,
  note: suggestion.note,
  createdAt: suggestion.createdAt,
  suggestedBy: suggestionPerson(suggestion.suggestedBy),
  fixedAt: suggestion.fixedAt,
  messages: (suggestion.messages ?? []).map(({ kind, body, by, at }) => ({
    kind,
    body,
    by: suggestionPerson(by),
    at,
  })),
})
