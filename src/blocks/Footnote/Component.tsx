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
        "not-prose motion-safe:target:animate-source-flash rounded-xs px-0.5 font-mono -tracking-widest",
      )}
      title={`Footnote ${index}: ${note}`}
    >
      <a
        className="text-brand-text font-semibold underline-offset-6 hover:underline"
        href={`#${describedById}`}
        aria-describedby={describedById}
      >
        {`[${index}]`}
      </a>
    </sup>
  )
}
