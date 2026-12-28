import { detectPlatform } from "@/blocks/SocialEmbed/helpers/detectPlatform"
import type { SocialPlatform } from "@/payload-types"

/** The path of a post, on a host `detectPlatform` has already matched. */
const POST_PATHS: Record<Exclude<SocialPlatform, "youtube">, RegExp> = {
  bluesky: /^\/profile\/[^/]+\/post\/[^/]+/,
  reddit: /^\/r\/[^/]+\/comments\/[^/]+/,
  tiktok: /\/video\/(\d+)/,
  twitter: /^\/\w+\/status\/\d+/,
}

const YOUTUBE_PATH = /^\/(?:embed|v|shorts|live)\/([^/]+)/

function parseOn(platform: SocialPlatform, input: string): URL | null {
  return detectPlatform(input) === platform ? new URL(input.trim()) : null
}

export function parseYouTubeVideoId(input: string): string | null {
  const url = parseOn("youtube", input)
  if (!url) return null
  if (url.hostname === "youtu.be") return url.pathname.split("/")[1] || null
  return url.searchParams.get("v") || url.pathname.match(YOUTUBE_PATH)?.[1] || null
}

export function parseTikTokPostId(input: string): string | null {
  return parseOn("tiktok", input)?.pathname.match(POST_PATHS.tiktok)?.[1] ?? null
}

/**
 * The platform of a link we can embed, or null: a post or video, not a profile, a community or
 * a short link that only redirects to one. The editor's tick, the save check and the adapters
 * all ask this, so they can't disagree. Browser-safe, since the tick runs in the admin.
 */
export function embeddablePlatform(input: string): SocialPlatform | null {
  const platform = detectPlatform(input)
  if (!platform) return null
  if (platform === "youtube") return parseYouTubeVideoId(input) ? platform : null
  return POST_PATHS[platform].test(new URL(input.trim()).pathname) ? platform : null
}
