import type { FootnoteBlock as FootnoteBlockType } from "@/payload-types"
import { cn } from "@/utilities/utils"
import React from "react"

interface FootnoteBlockProps extends FootnoteBlockType {
  className?: string
  /** This citation's own anchor, from `stampCitations`, when its source is cited more than once. */
  citationId?: string
}

export const FootnoteBlock: React.FC<FootnoteBlockProps> = ({
  note,
  index,
  className,
  citationId,
}) => {
  if (!note || typeof index !== "number") return null

  const referenceId = citationId ?? `footnote-ref-${index}`
  const describedById = `footnote-${index}`

  return (
    <sup
      id={referenceId}
      className={cn(
        className,
        "not-prose motion-safe:target:animate-source-flash rounded-xs px-0.5 font-sans tabular-nums",
      )}
      title={`Footnote ${index}: ${note}`}
    >
      <a
        className={cn(
          "text-brand-text font-semibold underline-offset-6 hover:underline",
          // The Settings global's "Footnote markers", which the layout puts on <body>.
          "in-data-[footnote-markers=brackets]:before:content-['['] in-data-[footnote-markers=brackets]:after:content-[']']",
          "in-data-[footnote-markers=parens]:before:content-['('] in-data-[footnote-markers=parens]:after:content-[')']",
        )}
        href={`#${describedById}`}
        aria-label={`Footnote ${index}`}
        aria-describedby={describedById}
      >
        {index}
      </a>
    </sup>
  )
}
