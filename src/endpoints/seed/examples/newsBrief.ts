import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle, validateWriters } from "../articles"
import { createBannerBlock } from "../features/banners"
import { createSocialEmbedBlock, SOCIAL_MEDIA_URLS } from "../features/social-embeds"
import { createTimelineBlock } from "../features/timeline"
import { createHeadingNode, createParagraph, createRichText } from "../richtext"

export const NEWS_BRIEF_SLUG = "committee-schedules-markup-after-week-of-delays"

const TITLE = "Committee Schedules Markup After a Week of Delays"

const embed = (platform: string) =>
  createSocialEmbedBlock(SOCIAL_MEDIA_URLS.find((item) => item.platform === platform)!)

/**
 * A short news piece published today, so it lands in the Google News sitemap: one writer, an
 * update banner at the top, two posts embedded as reporting, and a timeline of the week.
 */
export async function createNewsBriefExample(
  payload: Payload,
  writers: User[],
  mediaDocs: Media[],
  topics: number[] = [],
  context?: Record<string, unknown>,
): Promise<number> {
  validateWriters(writers)
  const hero = mediaDocs[2 % mediaDocs.length]?.id

  const article = await createArticle(
    payload,
    {
      title: TITLE,
      slug: NEWS_BRIEF_SLUG,
      authors: [writers[0]!.id],
      topics,
      heroImage: hero,
      publishedAt: new Date().toISOString(),
      meta: {
        title: TITLE,
        description:
          "The markup moves to Thursday after two postponements; members traded statements online all week.",
        image: hero,
      },
      content: createRichText([
        createBannerBlock(
          "info",
          "Update, 4 p.m.: The chair's office confirmed the Thursday time. This story has been updated.",
        ),
        createParagraph(
          "The committee will hold its markup on Thursday morning, its office said, after postponing twice in a week as members negotiated over amendments. The delay pushed a floor vote past the recess.",
        ),
        createParagraph(
          "Members made their cases in public while the talks went on in private. The ranking member posted a statement on Tuesday; the chair answered in a video the next day.",
        ),
        embed("bluesky"),
        createParagraph(
          "Staff on both sides said the amendment list had shrunk from forty to about a dozen by Wednesday night.",
        ),
        embed("youtube"),
        createHeadingNode("How the week went", "h2"),
        createTimelineBlock([
          {
            date: "2026-12-14",
            title: "Markup noticed",
            description: "The chair schedules the markup for Tuesday.",
          },
          {
            date: "2026-12-15",
            title: "First postponement",
            description: "Moved to Wednesday as amendments pile up.",
          },
          {
            date: "2026-12-16",
            title: "Second postponement",
            description: "Moved again while the amendment list is negotiated.",
          },
          {
            date: "2026-12-18",
            title: "Markup",
            description: "Scheduled for 10 a.m. Thursday.",
          },
        ]),
      ]),
    },
    // Keep the seeded snapshots: fetching them again fails offline and marks the embeds unavailable.
    { ...context, skipSocialEmbedSnapshot: true },
  )

  return article.id
}
