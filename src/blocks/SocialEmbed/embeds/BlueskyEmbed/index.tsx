import {
  BLUESKY_DISPLAY_NAME,
  fetchBlueskyOEmbed,
  sanitizeBlueskyHtml,
} from "@/blocks/SocialEmbed/adapters/bluesky.adapter"
import { EmbedError } from "@/blocks/SocialEmbed/embeds/EmbedError"
import { LiveEmbed } from "@/blocks/SocialEmbed/embeds/LiveEmbed"
import { shouldEnhance } from "@/blocks/SocialEmbed/helpers/snapshotFreshness"
import type { SocialEmbedBlock } from "@/payload-types"
import { isFailure } from "@/utilities/result"

export async function BlueskyEmbedBlock(props: SocialEmbedBlock): Promise<React.ReactNode> {
  const { url, snapshot, id } = props

  if (!id) {
    return (
      <EmbedError url={url} message="Embed Block ID not found" displayName={BLUESKY_DISPLAY_NAME} />
    )
  }

  // Sanitized again here: the snapshot is a stored field the API accepts from any writer,
  // so only what the sanitizer lets through is ever rendered as HTML.
  let html = snapshot?.html ? await sanitizeBlueskyHtml(snapshot.html) : null

  // Legacy behavior for backwards compatibility with blocks containing no snapshot
  if (html === null) {
    const result = await fetchBlueskyOEmbed({ url })
    if (isFailure(result)) {
      return (
        <EmbedError url={url} message={result.error.message} displayName={BLUESKY_DISPLAY_NAME} />
      )
    }
    html = await sanitizeBlueskyHtml(result.value.html)
  }

  return <LiveEmbed id={id} platform="bluesky" html={html} enhance={shouldEnhance(snapshot)} />
}
