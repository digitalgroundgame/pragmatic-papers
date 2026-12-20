import { TvIcon } from "lucide-react"

import { spokenText } from "@/blocks/narration"
import { defineBlock } from "@/blocks/types"

import type { SocialEmbedBlock } from "@/payload-types"
import { describeVisual } from "@/utilities/describeVisual"

import { socialEmbedToHTML } from "./converters"

const PLATFORM_LABELS: Record<NonNullable<SocialEmbedBlock["platform"]>, string> = {
  bluesky: "Bluesky",
  reddit: "Reddit",
  tiktok: "TikTok",
  twitter: "Twitter",
  youtube: "YouTube",
}

/**
 * The oEmbed title captured when the embed was last saved, usable as spoken detail, but only
 * from a successful fetch: `buildSnapshot` leaves sentinel titles like "No adapter found"
 * behind when it can't resolve a platform, and carries a stale title forward on network
 * failures.
 */
function snapshotTitle(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== "object") return ""
  const { status, title } = snapshot as Record<string, unknown>
  return status === "ok" ? spokenText(title) : ""
}

// Narration never reads the URL aloud: a spoken URL is unintelligible.
export const socialEmbedBlock = defineBlock<SocialEmbedBlock>({
  slug: "socialEmbed",
  picker: () => import("./picker"),
  html: socialEmbedToHTML,
  narrate: (fields) => {
    const platform = spokenText(fields.platform)
    return describeVisual(
      platform ? `an embedded ${platform} post` : "an embedded social media post",
      snapshotTitle(fields.snapshot),
    )
  },
  tableOfContents: ({ platform }) => ({
    label: platform ? `${PLATFORM_LABELS[platform]} embed` : "Social embed",
    icon: TvIcon,
  }),
})
