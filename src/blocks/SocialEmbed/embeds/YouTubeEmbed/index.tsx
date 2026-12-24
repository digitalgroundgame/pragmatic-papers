import {
  buildYouTubeSrc,
  YOUTUBE_DISPLAY_NAME,
} from "@/blocks/SocialEmbed/adapters/youtube.adapter"
import { EmbedError } from "@/blocks/SocialEmbed/embeds/EmbedError"
import { isGone } from "@/blocks/SocialEmbed/helpers/snapshotFreshness"
import type { SocialEmbedBlock } from "@/payload-types"

/** Builds the player from the link alone, so rendering never waits on YouTube. */
export function YouTubeEmbedBlock({ url, snapshot }: SocialEmbedBlock): React.ReactNode {
  if (isGone(snapshot)) {
    return (
      <EmbedError
        url={url}
        message="This video is unavailable."
        displayName={YOUTUBE_DISPLAY_NAME}
      />
    )
  }

  const src = buildYouTubeSrc(url)
  if (!src) {
    return <EmbedError url={url} message="Invalid URL" displayName={YOUTUBE_DISPLAY_NAME} />
  }

  return (
    <div className="my-8 flex justify-center">
      <div className="w-full max-w-[640px]">
        <div className="relative aspect-video">
          <iframe
            className="absolute inset-0 h-full w-full"
            src={src}
            title={snapshot?.title ?? "YouTube video"}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  )
}
