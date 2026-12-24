import { getAdapter } from "@/blocks/SocialEmbed/adapters"
import { OEmbedRequestError } from "@/blocks/SocialEmbed/helpers/fetchOEmbed"
import { isGone } from "@/blocks/SocialEmbed/helpers/snapshotFreshness"
import { isOEmbedRich, isOEmbedThumbnail } from "@/blocks/SocialEmbed/helpers/oEmbed"
import type { SocialEmbedBlock, SocialEmbedSnapshot } from "@/payload-types"
import { isFailure } from "@/utilities/result"

export type BuildSnapshotArgs = Pick<
  SocialEmbedBlock,
  "platform" | "url" | "snapshot" | "hideMedia" | "hideThread"
>

/**
 * What to store when an article is saved. A platform that's down or refusing requests leaves
 * the block's last snapshot as it was; one that says the post is gone marks it so and keeps
 * its text.
 */
export async function buildSnapshot({
  platform,
  url,
  snapshot = {},
  hideMedia,
  hideThread,
}: BuildSnapshotArgs): Promise<SocialEmbedSnapshot> {
  const adapter = getAdapter(platform)
  if (!adapter) {
    return {
      ...snapshot,
      status: "not_found",
      title: snapshot?.title ?? "No adapter found",
      fetchedAt: new Date().toISOString(),
    }
  }

  const result = await adapter.getOEmbed({
    url,
    ...(platform === "twitter" && {
      hideMedia,
      hideThread,
    }),
  })

  if (isFailure(result)) {
    // The snapshot sent with the save may be of the link this block had before.
    const previous = snapshot?.url === url ? snapshot : undefined
    const status = result.error instanceof OEmbedRequestError ? result.error.code : "error"
    const failed = { url, status, fetchedAt: new Date().toISOString() }
    if (!previous) return failed

    // Nor need it be one we fetched.
    const kept = {
      ...previous,
      html: previous.html ? await adapter.sanitize(previous.html) : undefined,
    }
    return isGone(failed) ? { ...kept, ...failed } : kept
  }

  const {
    provider_name: providerName,
    provider_url: providerURL,
    author_name: authorName,
    author_url: authorURL,
    title,
    ...rest
  } = result.value

  let html: string | undefined
  if (isOEmbedRich(result.value)) {
    html = await adapter.sanitize(result.value.html)
  }

  let thumbnailURL: string | undefined
  if (isOEmbedThumbnail(rest)) {
    thumbnailURL = rest.thumbnail_url
  }

  return {
    url,
    status: "ok",
    providerName,
    providerURL,
    authorName,
    authorURL,
    title,
    html,
    thumbnailURL,
    fetchedAt: new Date().toISOString(),
  }
}
