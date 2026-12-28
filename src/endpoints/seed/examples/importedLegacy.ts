import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle, validateWriters } from "../articles"
import { createLegacyEmbedBlock, SOCIAL_MEDIA_URLS } from "../features/social-embeds"
import { createParagraph, createRichText } from "../richtext"

export const IMPORTED_LEGACY_SLUG = "notes-from-the-first-volume-an-early-post"

const TITLE = "Notes From the First Volume"

const embed = (platform: string) =>
  createLegacyEmbedBlock(SOCIAL_MEDIA_URLS.find((item) => item.platform === platform)!)

/**
 * An article from the site's early days: published years ago, its embeds stored as the old
 * per-platform blocks, and a post on Substack it was imported to.
 */
export async function createImportedLegacyExample(
  payload: Payload,
  writers: User[],
  mediaDocs: Media[],
  topics: number[] = [],
  context?: Record<string, unknown>,
): Promise<number> {
  validateWriters(writers)
  const hero = mediaDocs[0]?.id

  const article = await createArticle(
    payload,
    {
      title: TITLE,
      slug: IMPORTED_LEGACY_SLUG,
      authors: [writers[0]!.id],
      topics,
      heroImage: hero,
      publishedAt: "2023-03-14T15:00:00.000Z",
      syndicateToSubstack: true,
      substackUrl: "https://thepragmaticpapers.substack.com/p/notes-from-the-first-volume",
      meta: {
        title: TITLE,
        description:
          "An early post, kept as it was: the embeds of the time and a copy on Substack.",
        image: hero,
      },
      content: createRichText([
        createParagraph(
          "The first volume came together in a few weeks, mostly from threads that had grown too long for the forum. This post collected the ones readers kept asking about.",
        ),
        embed("reddit"),
        createParagraph(
          "Some of the discussion happened on video, and the best of it is worth the hour.",
        ),
        embed("youtube"),
        createParagraph("And one post that started it all:"),
        embed("twitter"),
      ]),
    },
    context,
  )

  return article.id
}
