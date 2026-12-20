import { describe, expect, it } from "vitest"

import {
  LEGACY_EMBED_PLATFORMS,
  rewriteLegacyEmbeds,
} from "@/migrations/20261220_214558_legacy_social_embeds"

const doc = (...children: unknown[]) => ({ root: { type: "root", children } })

describe("rewriteLegacyEmbeds", () => {
  it.each(Object.entries(LEGACY_EMBED_PLATFORMS))(
    "rewrites %s into a socialEmbed block for %s",
    (blockType, platform) => {
      const block = {
        type: "block",
        version: 2,
        format: "",
        fields: { id: "b1", blockName: "", blockType, url: "https://example.com/post" },
      }
      expect(rewriteLegacyEmbeds(doc(block))).toEqual(
        doc({
          ...block,
          fields: { ...block.fields, blockType: "socialEmbed", platform },
        }),
      )
    },
  )

  it("keeps a legacy Twitter block's display options", () => {
    const fields = {
      blockType: "twitterEmbed",
      url: "https://x.com/a/status/1",
      hideMedia: true,
      hideThread: false,
    }
    expect(rewriteLegacyEmbeds(doc({ type: "block", fields }))).toEqual(
      doc({ type: "block", fields: { ...fields, blockType: "socialEmbed", platform: "twitter" } }),
    )
  })

  it("rewrites blocks nested inside other nodes and leaves the rest alone", () => {
    const paragraph = { type: "paragraph", children: [{ type: "text", text: "youtubeEmbed" }] }
    const media = { type: "block", fields: { blockType: "mediaBlock", media: 3 } }
    const quote = {
      type: "quote",
      children: [
        { type: "block", fields: { blockType: "youtubeEmbed", url: "https://youtu.be/x" } },
      ],
    }
    expect(rewriteLegacyEmbeds(doc(paragraph, media, quote))).toEqual(
      doc(paragraph, media, {
        type: "quote",
        children: [
          {
            type: "block",
            fields: { blockType: "socialEmbed", url: "https://youtu.be/x", platform: "youtube" },
          },
        ],
      }),
    )
  })

  it("returns null when there's nothing to rewrite", () => {
    const social = { type: "block", fields: { blockType: "socialEmbed", platform: "youtube" } }
    expect(rewriteLegacyEmbeds(doc(social))).toBeNull()
    expect(rewriteLegacyEmbeds(null)).toBeNull()
  })
})
