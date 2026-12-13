import { CMSLink } from "@/components/Link"
import type { FootnotesField } from "@/payload-types"
import { linkHref } from "@/utilities/linkField"
import { getClientURL } from "@/utilities/getURL"
import React from "react"

import { FootnoteListMore } from "./FootnoteListMore"

/** Sources shown before the "Show all" button on phones. */
export const PREVIEW_NARROW = 4
/** Sources shown before the "Show all" button from the `md` breakpoint up. */
export const PREVIEW_WIDE = 6
/** The fewest sources worth hiding: a shorter rest is shown with the preview. */
export const MIN_HIDDEN = 3

interface FootnoteListProps {
  footnotes?: FootnotesField
}

type Footnote = NonNullable<FootnotesField>[number]

const listClassName = "list-inside list-decimal font-serif"

interface FootnoteItemProps extends Footnote {
  /** Previewed from `md` up, but past the phone preview: hidden on phones until opened. */
  wideOnly?: boolean
}

const FootnoteItem: React.FC<FootnoteItemProps> = ({
  index,
  note,
  attributionEnabled,
  link,
  wideOnly,
}) => {
  const url = linkHref(link)
  return (
    <li
      data-preview={wideOnly ? "wide" : undefined}
      className={wideOnly ? "max-md:hidden max-md:group-data-open/sources:list-item" : undefined}
    >
      <span id={`footnote-${index}`} className="mr-1">
        {note}
      </span>
      {attributionEnabled && (
        <CMSLink
          link={link}
          className="text-brand-text text-sm wrap-anywhere underline shadow-none"
        >
          {link?.type === "reference" ? `${getClientURL()}${url}` : url}
        </CMSLink>
      )}
    </li>
  )
}

const FootnoteSection: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <section className="space-y-3">
    <h2>Sources</h2>
    {children}
  </section>
)

export const FootnoteList: React.FC<FootnoteListProps> = ({ footnotes }) => {
  if (!footnotes || !footnotes.length) return null

  const total = footnotes.length
  if (total < PREVIEW_NARROW + MIN_HIDDEN) {
    return (
      <FootnoteSection>
        <ol className={listClassName}>
          {footnotes.map((footnote) => (
            <FootnoteItem key={footnote.index} {...footnote} />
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
      <FootnoteItem key={footnote.index} {...footnote} wideOnly={i >= PREVIEW_NARROW} />
    ))
  const rest = footnotes
    .slice(wide)
    .map((footnote) => <FootnoteItem key={footnote.index} {...footnote} />)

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
