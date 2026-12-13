import { CMSLink } from "@/components/Link"
import type { FootnotesField } from "@/payload-types"
import { linkHref } from "@/utilities/linkField"
import { getClientURL } from "@/utilities/getURL"
import React from "react"

import { cn } from "@/utilities/utils"
import { ArrowUpRightIcon } from "lucide-react"

import { BacklinkMemory } from "./BacklinkMemory"
import { citationLetter, type Citations } from "./citations"
import { FootnoteListMore } from "./FootnoteListMore"

export { stampCitations, type Citations } from "./citations"

/** Sources shown before the "Show all" button on phones. */
export const PREVIEW_NARROW = 4
/** Sources shown before the "Show all" button from the `md` breakpoint up. */
export const PREVIEW_WIDE = 6
/** The fewest sources worth hiding: a shorter rest is shown with the preview. */
export const MIN_HIDDEN = 3

interface FootnoteListProps {
  footnotes?: FootnotesField
  /** Where each source is cited in the text, from `stampCitations`, for the links back. */
  citations?: Citations
}

type Footnote = NonNullable<FootnotesField>[number]

/** The site a source link points to, `senate.gov` for `https://www.senate.gov/…`. */
export function sourceSite(href: string): string {
  try {
    return new URL(href, getClientURL()).hostname.replace(/^www\./, "")
  } catch {
    return href
  }
}

interface FootnoteItemProps extends Footnote {
  citedAt?: string[]
  /** Previewed from `md` up, but past the phone preview: hidden on phones until opened. */
  wideOnly?: boolean
  /** Its place among the sources the list reveals on opening, which staggers their fade-in. */
  reveal?: number
}

const badgeClassName =
  "border-brand/40 text-brand-text hover:border-brand hover:bg-brand/5 absolute top-1.5 left-0 border inline-flex h-5 min-w-6 items-center justify-center rounded-sm px-1 font-sans text-xs font-semibold tabular-nums transition-colors motion-reduce:transition-none"

const FootnoteItem: React.FC<FootnoteItemProps> = ({
  index,
  note,
  attributionEnabled,
  link,
  citedAt = [],
  wideOnly,
  reveal,
}) => {
  const url = linkHref(link)
  const href = url && link?.type === "reference" ? `${getClientURL()}${url}` : url
  return (
    <li
      data-preview={wideOnly ? "wide" : undefined}
      className={cn(
        "motion-safe:has-[span:target]:animate-source-flash relative rounded-xs py-0.5 pl-10",
        wideOnly && "max-md:hidden max-md:group-data-open/sources:block",
        reveal !== undefined &&
          "motion-safe:group-data-open/sources:animate-in motion-safe:group-data-open/sources:fade-in motion-safe:group-data-open/sources:slide-in-from-top-1 fill-mode-both",
      )}
      style={
        reveal !== undefined ? { animationDelay: `${Math.min(reveal, 10) * 40}ms` } : undefined
      }
    >
      {citedAt[0] ? (
        <a
          href={`#${citedAt[0]}`}
          data-backlink={index}
          aria-label={`Back to footnote ${index} in the text`}
          className={badgeClassName}
        >
          {index}
        </a>
      ) : (
        <span className={badgeClassName}>{index}</span>
      )}
      {citedAt.length > 1 && (
        <sup className="mr-1.5 space-x-1 font-mono text-xs font-semibold">
          {citedAt.map((id, i) => (
            <a
              key={id}
              href={`#${id}`}
              aria-label={`Back to citation ${citationLetter(i + 1)} of footnote ${index}`}
              className="text-brand-text hover:underline"
            >
              {citationLetter(i + 1)}
            </a>
          ))}
        </sup>
      )}
      <span id={`footnote-${index}`} className="mr-1.5">
        {note}
      </span>
      {attributionEnabled && href && (
        <CMSLink
          link={link}
          title={href}
          className="group/chip bg-muted text-foreground hover:bg-accent inline-flex items-center gap-0.5 rounded-sm px-1.5 align-baseline font-sans text-sm transition-colors motion-reduce:transition-none"
        >
          {sourceSite(href)}
          <ArrowUpRightIcon
            aria-hidden
            className="text-brand-text size-3.5 transition-transform group-hover/chip:translate-x-px group-hover/chip:-translate-y-px motion-reduce:transition-none"
          />
        </CMSLink>
      )}
    </li>
  )
}

const listClassName = "font-serif"

const FootnoteSection: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <section className="space-y-3">
    <h2>Sources</h2>
    {children}
    <BacklinkMemory />
  </section>
)

export const FootnoteList: React.FC<FootnoteListProps> = ({ footnotes, citations = {} }) => {
  if (!footnotes || !footnotes.length) return null

  const total = footnotes.length
  if (total < PREVIEW_NARROW + MIN_HIDDEN) {
    return (
      <FootnoteSection>
        <ol className={listClassName}>
          {footnotes.map((footnote) => (
            <FootnoteItem
              key={footnote.index}
              {...footnote}
              citedAt={citations[footnote.index ?? 0]}
            />
          ))}
        </ol>
      </FootnoteSection>
    )
  }

  // Wider screens preview more, and hide the rest only when that hides enough of them.
  const wide = total - PREVIEW_WIDE >= MIN_HIDDEN ? PREVIEW_WIDE : total
  const preview = footnotes
    .slice(0, wide)
    .map((footnote, i) => (
      <FootnoteItem
        key={footnote.index}
        {...footnote}
        citedAt={citations[footnote.index ?? 0]}
        wideOnly={i >= PREVIEW_NARROW}
        reveal={i >= PREVIEW_NARROW ? i - PREVIEW_NARROW : undefined}
      />
    ))
  const rest = footnotes
    .slice(wide)
    .map((footnote, i) => (
      <FootnoteItem
        key={footnote.index}
        {...footnote}
        citedAt={citations[footnote.index ?? 0]}
        reveal={i}
      />
    ))

  return (
    <FootnoteSection>
      <FootnoteListMore
        total={total}
        preview={<ol className={listClassName}>{preview}</ol>}
        rest={
          rest.length > 0 ? (
            <ol className={listClassName} start={wide + 1}>
              {rest}
            </ol>
          ) : undefined
        }
      />
    </FootnoteSection>
  )
}
