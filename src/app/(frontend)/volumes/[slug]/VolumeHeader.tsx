import type React from "react"

import { volumeTitles } from "@/collections/Volumes/volumeTitle"
import { PageHeader } from "@/components/PageShell"
import type { Volume } from "@/payload-types"

/**
 * A volume's number as the eyebrow and its title as the heading. A volume with no title, or one
 * that only repeats its number, has its number as the heading instead.
 */
export function VolumeHeader({
  volume,
}: {
  volume: Pick<Volume, "title" | "volumeNumber">
}): React.ReactNode {
  const { label, title } = volumeTitles(volume)
  return title ? <PageHeader eyebrow={label} title={title} /> : <PageHeader title={label} />
}
