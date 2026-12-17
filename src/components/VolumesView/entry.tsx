import type { Volume } from "@/payload-types"
import { cn } from "@/utilities/utils"
import React from "react"

import { HoverPrefetchLink } from "@/components/Link/HoverPrefetchLink"
import { SharedElement } from "@/components/PageTransition"
import { Separator } from "@/components/ui/separator"
import { formatLongDate } from "@/utilities/formatDate"
import { docPath } from "@/utilities/routes"
import { isSpecialEdition, volumeTitles } from "@/collections/Volumes/volumeTitle"

// import { Media } from '@/components/Media'

export type EntryVolumeData = Pick<
  Volume,
  "slug" | "description" | "title" | "volumeNumber" | "publishedAt"
>

export const Entry: React.FC<{
  alignItems?: "center"
  className?: string
  doc?: EntryVolumeData
  relationTo?: "volumes"
  title?: string
}> = (props) => {
  const { className, doc, relationTo = "volumes", title: titleFromProps } = props

  const { slug, description, title, volumeNumber, publishedAt } = doc || {}

  const titleToUse = titleFromProps || title
  const sanitizedDescription = description?.replace(/\s/g, " ") // replace non-breaking space with white space
  const href = docPath(relationTo, slug ?? "")

  return (
    <div className={cn("group/card space-y-3 overflow-hidden", className)}>
      {titleToUse && (
        <SharedElement path={href} part="title">
          <h3 className="text-foreground card-hover:text-foreground/80">
            <HoverPrefetchLink href={href}>{titleToUse}</HoverPrefetchLink>
          </h3>
        </SharedElement>
      )}
      <div className="text-brand-text flex gap-2 text-left font-serif">
        {(volumeNumber || isSpecialEdition(slug)) && (
          <span className="font-semibold">{volumeTitles({ volumeNumber, slug }).label}</span>
        )}
        <span>•</span>
        {publishedAt && (
          <HoverPrefetchLink
            href={href}
            className="font-semibold underline-offset-2 hover:underline"
          >
            <time dateTime={publishedAt}>{formatLongDate(publishedAt)}</time>
          </HoverPrefetchLink>
        )}
      </div>
      {description && (
        <div className="text-foreground max-w-3xl font-serif">
          {description && <p>{sanitizedDescription}</p>}
        </div>
      )}
      <Separator className="mt-6" />
    </div>
  )
}
