import type React from "react"

import { Media } from "@/components/Media"
import { isMedia } from "@/components/Media/types"
import type { Volume } from "@/payload-types"
import { cn } from "@/utilities/utils"

/**
 * The top of a volume's page. With a cover it's laid out like a magazine's: the cover on the
 * left and the heading beside it, sitting at the cover's foot, stacked under the cover on a
 * phone. The editor's note starts below, at full width. Without a cover, the heading is all.
 */
export function VolumeLead({
  cover,
  children,
}: {
  cover: Volume["cover"]
  children: React.ReactNode
}): React.ReactNode {
  const media = isMedia(cover) ? cover : null
  return (
    <div
      data-slot="volume-lead"
      className={cn(
        media &&
          "grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-end md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
      )}
    >
      {media && (
        <Media
          media={media}
          variant="large"
          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 40vw, 420px"
          preload
          className="h-auto w-full border shadow"
        />
      )}
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
  )
}
