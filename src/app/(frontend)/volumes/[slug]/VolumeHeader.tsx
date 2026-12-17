import type React from "react"

import { volumeTitles } from "@/collections/Volumes/volumeTitle"
import { SharedElement } from "@/components/PageTransition"
import { PageHeader } from "@/components/PageShell"
import type { Volume } from "@/payload-types"
import { docPath } from "@/utilities/routes"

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
  const heading = title ?? label
  return (
    <PageHeader
      eyebrow={title ? label : undefined}
      title={
        volume.slug ? (
          // The volume entry that links here morphs into this.
          <SharedElement path={docPath("volumes", volume.slug)} part="title">
            <span className="block">{heading}</span>
          </SharedElement>
        ) : (
          heading
        )
      }
      titleClassName={TITLE_SIZE}
    />
  )
}
