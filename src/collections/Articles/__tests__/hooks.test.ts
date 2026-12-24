import { closeSuggestionsOnTrash } from "@/collections/Suggestions/hooks/articleHooks"
import type { Field } from "payload"
import { describe, expect, it } from "vitest"

import { detectMathBlocks } from "@/collections/Articles/hooks/detectMathBlocks"
import { generateBlockImages } from "@/collections/Articles/hooks/generateBlockImages"
import { generateFootnotes } from "@/collections/Articles/hooks/generateFootnotes"
import { grantAuthorsPublicProfile } from "@/collections/Articles/hooks/grantAuthorsPublicProfile"
import {
  clearPublishNotices,
  notifyAuthorsOnPublish,
} from "@/collections/Articles/hooks/notifyAuthorsOnPublish"
import { populateMetaImageFromHero } from "@/collections/Articles/hooks/populateMetaImageFromHero"
import { revalidateArticle } from "@/collections/Articles/hooks/revalidateArticle"
import { setCreatedBy } from "@/collections/Articles/hooks/setCreatedBy"
import { setPublishedAtDefault } from "@/collections/Articles/hooks/setPublishedAtDefault"
import { revalidateNavLinks } from "@/hooks/revalidateNavLinks"
import { rememberReadersCopy } from "@/utilities/readersCopy"
import { Articles } from "../index"

describe("Articles hooks", () => {
  it("remembers the readers' copy first, then records the creator before the content hooks", () => {
    expect(Articles.hooks?.beforeChange).toEqual([
      rememberReadersCopy,
      setCreatedBy,
      generateFootnotes,
      detectMathBlocks,
      populateMetaImageFromHero,
    ])
  })

  it("draws the feed's block images before revalidating, then grants public profiles, tells the authors and closes suggestions", () => {
    expect(Articles.hooks?.afterChange).toEqual([
      generateBlockImages,
      revalidateArticle,
      revalidateNavLinks,
      grantAuthorsPublicProfile,
      notifyAuthorsOnPublish,
      closeSuggestionsOnTrash,
    ])
  })

  it("clears a deleted article's bell notices", () => {
    expect(Articles.hooks?.afterDelete).toContain(clearPublishNotices)
  })

  it("defaults publishedAt on the field itself", () => {
    const publishedAt = Articles.fields.find(
      (field): field is Extract<Field, { type: "date" }> =>
        "name" in field && field.name === "publishedAt",
    )

    expect(publishedAt?.hooks?.beforeChange).toEqual([setPublishedAtDefault])
  })
})
