import type { Suggestion } from "@/payload-types"

export const SUGGESTIONS_SLUG = "suggestions"

export type SuggestionReason = Suggestion["reasons"][number]

export type SuggestionMessageKind = NonNullable<Suggestion["messages"]>[number]["kind"]

/** The longest note or reply, in characters. */
export const SUGGESTION_TEXT_MAX = 500

/** What an editor can say an article needs, in the order the form lists them. */
export const SUGGESTION_REASONS: { value: SuggestionReason; label: string }[] = [
  { value: "hero", label: "Needs hero" },
  { value: "title", label: "Fix title" },
  { value: "seo", label: "Needs SEO" },
  { value: "meta-image", label: "Needs meta image" },
  { value: "copy-edit", label: "Needs copy edit" },
  { value: "other", label: "Other" },
]

export const reasonLabels = (reasons: readonly SuggestionReason[]): string[] =>
  SUGGESTION_REASONS.filter(({ value }) => reasons.includes(value)).map(({ label }) => label)
