import type { ArticleFlag } from "@/payload-types"

export const ARTICLE_FLAGS_SLUG = "article-flags"

export type FlagReason = ArticleFlag["reasons"][number]

export type FlagMessageKind = NonNullable<ArticleFlag["messages"]>[number]["kind"]

/** The longest note or reply, in characters. */
export const FLAG_TEXT_MAX = 500

/** What an editor can say an article needs, in the order the form lists them. */
export const FLAG_REASONS: { value: FlagReason; label: string }[] = [
  { value: "hero", label: "Needs hero" },
  { value: "title", label: "Fix title" },
  { value: "seo", label: "Needs SEO" },
  { value: "meta-image", label: "Needs meta image" },
  { value: "copy-edit", label: "Needs copy edit" },
  { value: "other", label: "Other" },
]

export const reasonLabels = (reasons: readonly FlagReason[]): string[] =>
  FLAG_REASONS.filter(({ value }) => reasons.includes(value)).map(({ label }) => label)
