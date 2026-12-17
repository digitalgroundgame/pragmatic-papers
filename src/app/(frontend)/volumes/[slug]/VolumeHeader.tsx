import type React from "react"

import { volumeTitles } from "@/collections/Volumes/volumeTitle"
import { PageHeader } from "@/components/PageShell"
import type { Volume } from "@/payload-types"

/** A step above the site's one h1 size: a volume's title is the issue's cover line. */
const TITLE_SIZE = "text-5xl md:text-6xl"

/**
 * A volume's number as the eyebrow and its title as the heading. A volume with no title, or one
 * that only repeats its number, has its number as the heading instead.
 */
export function VolumeHeader({
  volume,
}: {
  volume: Pick<Volume, "title" | "volumeNumber"> & Partial<Pick<Volume, "slug">>
}): React.ReactNode {
  const { label, title } = volumeTitles(volume)
  return (
    <PageHeader
      eyebrow={title ? label : undefined}
      title={title ?? label}
      titleClassName={TITLE_SIZE}
    />
  )
}
