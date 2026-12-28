import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createImportedLegacyExample, IMPORTED_LEGACY_SLUG } from "./examples/importedLegacy"
import { createLongFormExample, LONG_FORM_SLUG } from "./examples/longForm"
import { createNewsBriefExample, NEWS_BRIEF_SLUG } from "./examples/newsBrief"
import { createPictureEssayExample, PICTURE_ESSAY_SLUG } from "./examples/pictureEssay"
import { createTechnicalNoteExample, TECHNICAL_NOTE_SLUG } from "./examples/technicalNote"
import { createMoCongressionalMapsArticle } from "./features/interactive-maps"
import { createRichTextShowcaseArticle } from "./features/rich-text-showcase"
import { createTableOfContentsArticle } from "./features/table-of-contents"
import { createSenateLeaderWhipCount, createWhipCountArticle } from "./features/whip-count"

/**
 * Feature articles that `pnpm showcase` can push onto a live environment, such
 * as a PR preview or staging. Unlike `seed()`, pushing only adds: an entry
 * whose slug already exists is skipped, and nothing is deleted.
 *
 * This is a catalog, not a queue: each push names the slugs it wants (a PR
 * names them in its description), so entries stay here after their PR merges.
 * Register a seeded article by adding its seed with the slug it creates.
 *
 * The long-form example is pushed without its narration and its footnote citing another
 * article, which need a narrator account and an article the target may not have. Topics are
 * left empty, since the target's topic ids aren't known.
 */
export interface ShowcaseEntry {
  slug: string
  create: (
    payload: Payload,
    writers: User[],
    media: Media[],
    context?: Record<string, unknown>,
  ) => Promise<number>
  /**
   * What the article links to, made again when it is missing though the article is there
   * (a migration that dropped it, an editor who deleted it). Runs instead of `create` for an
   * article that exists, and must leave what it finds alone.
   */
  ensure?: (payload: Payload) => Promise<void>
}

export const showcaseEntries: ShowcaseEntry[] = [
  {
    slug: "finding-your-way-table-of-contents",
    create: (payload, writers, media, context) =>
      createTableOfContentsArticle(payload, writers, media, [], context),
  },
  {
    slug: "rich-text-showcase",
    create: (payload, writers, media, context) =>
      createRichTextShowcaseArticle(payload, writers, media, [], context),
  },
  {
    slug: LONG_FORM_SLUG,
    create: (payload, writers, media, context) =>
      createLongFormExample(payload, writers, media, {}, context),
  },
  {
    slug: NEWS_BRIEF_SLUG,
    create: (payload, writers, media, context) =>
      createNewsBriefExample(payload, writers, media, [], context),
  },
  {
    slug: TECHNICAL_NOTE_SLUG,
    create: (payload, writers, media, context) =>
      createTechnicalNoteExample(payload, writers, media, [], context),
  },
  {
    slug: IMPORTED_LEGACY_SLUG,
    create: (payload, writers, media, context) =>
      createImportedLegacyExample(payload, writers, media, [], context),
  },
  {
    slug: PICTURE_ESSAY_SLUG,
    create: (payload, writers, media, context) =>
      createPictureEssayExample(payload, writers[0]!, media, [], context),
  },
  {
    // Also creates the whip count interactive the article links to, which takes an editor's account.
    slug: "whip-counts-draft-your-own-leadership-vote",
    create: (payload, writers, media, context) =>
      createWhipCountArticle(payload, writers, media, [], context),
    ensure: (payload) => createSenateLeaderWhipCount(payload),
  },
  {
    slug: "missouri-shifting-margins-119-120-congressional-maps",
    create: (payload, writers, media, context) =>
      createMoCongressionalMapsArticle(payload, writers, media, [], context),
  },
]
