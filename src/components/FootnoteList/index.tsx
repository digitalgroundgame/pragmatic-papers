import { CMSLink } from "@/components/Link"
import type { FootnotesField } from "@/payload-types"
import { linkHref } from "@/utilities/linkField"
import { getClientURL } from "@/utilities/getURL"
import React from "react"

import { cn } from "@/utilities/utils"
import { ArrowUpRightIcon } from "lucide-react"

import { BacklinkMemory } from "./BacklinkMemory"
import { citationLetter, type Citations } from "./citations"
import { FootnoteListMore, type HiddenFrom } from "./FootnoteListMore"
import { SourceTooltip } from "./SourceTooltip"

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
    // Only site paths resolve against this site: `www.x.org/…` typed without a scheme isn't ours.
    const url = new URL(href, href.startsWith("/") ? getClientURL() : undefined)
    // `mailto:` and `tel:` have no host, so show what the editor typed.
    return url.hostname.replace(/^www\./, "") || href
  } catch {
    return href
  }
}

interface FootnoteItemProps extends Footnote {
  citedAt?: string[]
  /**
   * Hidden until the list opens, with `hidden="until-found"` so find in page still reaches it:
   * on phones only (`phones`, previewed from `md` up) or at every width (`all`). Hidden sources
   * fade in together when the list opens.
   */
  hide?: HiddenFrom
}

const numberClassName = "text-brand-text font-sans font-semibold tabular-nums"

const FootnoteItem: React.FC<FootnoteItemProps> = ({
  index,
  note,
  attributionEnabled,
  link,
  citedAt = [],
  hide,
}) => {
  const url = linkHref(link)
  const href = url && link?.type === "reference" ? `${getClientURL()}${url}` : url
  return (
    <li
      data-hidden={hide}
      className={cn(
        // A source hidden until found keeps its own box, so it drops its padding to take no room.
        "motion-safe:has-[span:target]:animate-source-flash rounded-xs py-0.5 [&[hidden]]:py-0",
        // React renders `hidden` only as a boolean, so FootnoteListMore sets `until-found` once it
        // runs; until then (`data-pending`) the hidden sources are simply not shown.
        hide === "all" && "group-data-pending/list:hidden",
        hide === "phones" && "max-md:group-data-pending/list:hidden",
        // From `md` up the phone-only ones are previewed: shown despite `hidden` (`block` for
        // browsers that read `until-found` as plain `hidden`).
        hide === "phones" && "md:block md:[content-visibility:visible] md:[&[hidden]]:py-0.5",
        hide === "all" &&
          "motion-safe:group-data-open/sources:animate-in motion-safe:group-data-open/sources:fade-in motion-safe:group-data-open/sources:slide-in-from-top-1 fill-mode-both",
        // Wider screens already show these, so only phones fade them in.
        hide === "phones" &&
          "motion-safe:max-md:group-data-open/sources:animate-in motion-safe:max-md:group-data-open/sources:fade-in motion-safe:max-md:group-data-open/sources:slide-in-from-top-1 fill-mode-both",
      )}
    >
      {citedAt[0] ? (
        <a
          href={`#${citedAt[0]}`}
          data-backlink={index}
          aria-label={`Back to footnote ${index} in the text`}
          className={cn(numberClassName, "hover:underline")}
        >
          {index}
        </a>
      ) : (
        <span className={numberClassName}>{index}</span>
      )}{" "}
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
        <SourceTooltip href={href}>
          <CMSLink
            link={link}
            className="group/chip bg-muted text-foreground hover:bg-accent inline-flex items-center gap-0.5 rounded-sm px-1.5 align-baseline font-sans text-sm transition-colors motion-reduce:transition-none"
          >
            {sourceSite(href)}
            <ArrowUpRightIcon
              aria-hidden
              className="text-brand-text size-3.5 transition-transform group-hover/chip:translate-x-px group-hover/chip:-translate-y-px motion-reduce:transition-none"
            />
          </CMSLink>
        </SourceTooltip>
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
  const hideFor = (i: number): HiddenFrom | undefined =>
    i < PREVIEW_NARROW ? undefined : i < wide ? "phones" : "all"

  return (
    <FootnoteSection>
      <FootnoteListMore total={total} hidesOnWideScreens={wide < total}>
        <ol className={listClassName}>
          {footnotes.map((footnote, i) => (
            <FootnoteItem
              key={footnote.index}
              {...footnote}
              citedAt={citations[footnote.index ?? 0]}
              hide={hideFor(i)}
            />
          ))}
        </ol>
      </FootnoteListMore>
    </FootnoteSection>
  )
}
