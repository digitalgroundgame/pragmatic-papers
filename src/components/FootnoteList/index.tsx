import { CMSLink } from "@/components/Link"
import type { FootnotesField } from "@/payload-types"
import { linkHref } from "@/utilities/linkField"
import { getClientURL } from "@/utilities/getURL"
import React from "react"

import { FootnoteListMore } from "./FootnoteListMore"

/** Sources shown before the "Show all" button. */
export const PREVIEW_COUNT = 3
/** The fewest sources worth hiding: a shorter rest is shown with the preview. */
const MIN_HIDDEN = 3

interface FootnoteListProps {
  footnotes?: FootnotesField
}

type Footnote = NonNullable<FootnotesField>[number]

const listClassName = "list-inside list-decimal font-serif"

const FootnoteItem: React.FC<Footnote> = ({ index, note, attributionEnabled, link }) => {
  const url = linkHref(link)
  return (
    <li>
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

export const FootnoteList: React.FC<FootnoteListProps> = ({ footnotes }) => {
  if (!footnotes || !footnotes.length) return null

  const items = footnotes.map((footnote) => <FootnoteItem key={footnote.index} {...footnote} />)
  const collapse = items.length >= PREVIEW_COUNT + MIN_HIDDEN

  return (
    <section className="space-y-3">
      <h2>Sources</h2>
      {/* One block, so the hidden rest continues the preview without a gap. */}
      <div>
        <ol className={listClassName}>{collapse ? items.slice(0, PREVIEW_COUNT) : items}</ol>
        {collapse && (
          <FootnoteListMore total={items.length}>
            <ol className={listClassName} start={PREVIEW_COUNT + 1}>
              {items.slice(PREVIEW_COUNT)}
            </ol>
          </FootnoteListMore>
        )}
      </div>
    </section>
  )
}
