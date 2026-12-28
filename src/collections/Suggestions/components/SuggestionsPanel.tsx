"use client"

import { useConfig } from "@payloadcms/ui"
import { useState } from "react"

import type { Suggestion } from "@/payload-types"

import type { SuggestionPerson } from "../people"
import { SUGGESTIONS_SLUG, type SuggestionReason } from "../reasons"
import type { SuggestionView } from "../view"
import { SuggestionList } from "./SuggestionList"

type Saved = { doc: Suggestion; error?: undefined } | { doc?: undefined; error: string }

async function save(url: string, method: "POST" | "PATCH", body: object): Promise<Saved> {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null)
  const result = (await response?.json().catch(() => null)) as {
    doc?: Suggestion
    errors?: { message?: string }[]
  } | null
  if (response?.ok && result?.doc) return { doc: result.doc }
  return { error: result?.errors?.[0]?.message ?? "Couldn't save that. Try again." }
}

/** The article's suggestions, wired to the suggestions collection's API. */
export function SuggestionsPanel({
  articleId,
  canManage,
  viewer,
  initialSuggestions,
}: {
  articleId: number | string
  canManage: boolean
  /** Whoever is looking, for what they just said. */
  viewer: SuggestionPerson | null
  initialSuggestions: SuggestionView[]
}): React.ReactNode {
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const [suggestions, setSuggestions] = useState(initialSuggestions)
  const url = `${api}/${SUGGESTIONS_SLUG}`

  const change = (id: number, next: (suggestion: SuggestionView) => SuggestionView): void =>
    setSuggestions((current) =>
      current.map((suggestion) => (suggestion.id === id ? next(suggestion) : suggestion)),
    )

  const onSuggestion = async (
    reasons: SuggestionReason[],
    note: string,
  ): Promise<string | null> => {
    const { doc, error } = await save(`${url}?depth=0`, "POST", {
      article: articleId,
      reasons,
      note: note || null,
    })
    if (!doc) return error
    setSuggestions((current) => [
      {
        id: doc.id,
        status: doc.status,
        waitingOn: doc.waitingOn,
        reasons: doc.reasons,
        note: doc.note,
        createdAt: doc.createdAt,
        suggestedBy: viewer,
        messages: [],
      },
      ...current,
    ])
    return null
  }

  const onMessage = async (id: number, body: string): Promise<string | null> => {
    const { doc, error } = await save(`${url}/${id}/messages`, "POST", { body })
    if (!doc) return error
    const said = doc.messages?.at(-1)
    change(id, (suggestion) => ({
      ...suggestion,
      waitingOn: doc.waitingOn,
      messages: said ? [...suggestion.messages, { ...said, by: viewer }] : suggestion.messages,
    }))
    return null
  }

  const onFixed = async (id: number): Promise<string | null> => {
    const { doc, error } = await save(`${url}/${id}?depth=0`, "PATCH", { status: "fixed" })
    if (!doc) return error
    change(id, (suggestion) => ({ ...suggestion, status: "fixed", fixedAt: doc.fixedAt }))
    return null
  }

  return (
    <SuggestionList
      canManage={canManage}
      suggestions={suggestions}
      onSuggestion={onSuggestion}
      onMessage={onMessage}
      onFixed={onFixed}
    />
  )
}
