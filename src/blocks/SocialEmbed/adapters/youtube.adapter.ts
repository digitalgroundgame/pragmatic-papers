import { SocialAdapter } from "@/blocks/SocialEmbed/adapters/base.adapter"
import { parseYouTubeVideoId } from "@/blocks/SocialEmbed/helpers/embeddableUrl"
import { fetchOEmbed } from "@/blocks/SocialEmbed/helpers/fetchOEmbed"
import type { OEmbedRequestQuery, OEmbedVideo } from "@/blocks/SocialEmbed/helpers/oEmbed"
import type { Prettify } from "@/utilities/prettify"
import { failure, type Result } from "@/utilities/result"
import sanitizeHtml from "sanitize-html"

export type YouTubeOEmbedOptions = OEmbedRequestQuery

export type YouTubeOEmbedResponse = Prettify<OEmbedVideo>

/** Seconds into the video from a link's `t` or `start`: `90`, `90s` or `1h2m3s`. */
function parseStart(url: URL): number {
  const value = url.searchParams.get("t") ?? url.searchParams.get("start") ?? ""
  const [, h = 0, m = 0, s = 0] = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/) ?? []
  return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

/** The player's address for a video link, or null when the link has no video in it. */
export function buildYouTubeSrc(url: string): string | null {
  const id = parseYouTubeVideoId(url)
  if (!id) return null
  const src = new URL(`https://www.youtube.com/embed/${encodeURIComponent(id)}`)
  src.searchParams.set("feature", "oembed")
  const start = parseStart(new URL(url.trim()))
  if (start > 0) src.searchParams.set("start", String(start))
  return src.toString()
}

class YouTubeAdapter extends SocialAdapter<YouTubeOEmbedOptions, YouTubeOEmbedResponse> {
  readonly maxWidth = 640
  readonly displayName = "YouTube"

  isValidUrl(url: string): boolean {
    return parseYouTubeVideoId(url) !== null
  }

  buildUrl(options: YouTubeOEmbedOptions): URL {
    const { maxwidth = this.maxWidth, maxheight } = options
    // Shorts, live and mobile links are asked for as the video they show.
    const id = parseYouTubeVideoId(options.url)
    const url = id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : options.url
    const endpoint = new URL("https://www.youtube.com/oembed")
    endpoint.searchParams.set("url", url)
    endpoint.searchParams.set("format", "json")
    endpoint.searchParams.set("maxwidth", String(maxwidth))
    if (maxheight != null) endpoint.searchParams.set("maxheight", String(maxheight))
    return endpoint
  }

  async getOEmbed(
    options: YouTubeOEmbedOptions,
    init?: RequestInit,
  ): Promise<Result<YouTubeOEmbedResponse, Error>> {
    if (!this.isValidUrl(options.url)) {
      return failure(new Error("Invalid YouTube URL."))
    }
    return await fetchOEmbed<YouTubeOEmbedResponse>(this.buildUrl(options), init)
  }

  async sanitize(html: string): Promise<string> {
    return sanitizeHtml(html, {
      allowedTags: ["iframe"],
      allowedAttributes: {
        iframe: [
          "src",
          "width",
          "height",
          "frameborder",
          "allow",
          "referrerpolicy",
          "allowfullscreen",
          "title",
        ],
      },
      allowedSchemes: ["http", "https"],
      allowProtocolRelative: false,
      // The player only: an iframe to anywhere else loses its src.
      allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com"],
      allowIframeRelativeUrls: false,
    })
  }
}

export const youtubeAdapter = new YouTubeAdapter()

export function fetchYouTubeOEmbed(
  options: YouTubeOEmbedOptions,
  init?: RequestInit,
): Promise<Result<YouTubeOEmbedResponse, Error>> {
  return youtubeAdapter.getOEmbed(options, init)
}

export const YOUTUBE_DISPLAY_NAME = youtubeAdapter.displayName
