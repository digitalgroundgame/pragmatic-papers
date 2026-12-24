import { APIError, type CollectionBeforeChangeHook } from "payload"

import type { ArticleFlag } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import { ARTICLE_FLAGS_SLUG } from "../reasons"

const notAnswered = { reply: null, readyAt: null, readyBy: null }

/** Whether an edit asks the article's writers for something their answer didn't cover. */
const asksAnew = (data: Partial<ArticleFlag>, before: ArticleFlag): boolean =>
  (data.note !== undefined && (data.note || null) !== (before.note || null)) ||
  (data.reasons !== undefined &&
    [...data.reasons].sort().join() !== [...before.reasons].sort().join())

/**
 * Records who flagged an article and who fixed it, keeps an article to one open flag, and drops
 * its writers' answer once an editor asks for something else, so they can answer again.
 */
export const trackFlagStatus: CollectionBeforeChangeHook<ArticleFlag> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation === "create") data.flaggedBy = (req.user?.id as number | undefined) ?? null

  const status = data.status ?? originalDoc?.status ?? "open"
  if (status === originalDoc?.status) {
    if (status === "open" && originalDoc.readyAt && asksAnew(data, originalDoc)) {
      Object.assign(data, notAnswered)
    }
    return data
  }

  if (status === "fixed") {
    data.fixedBy = (req.user?.id as number | undefined) ?? null
    data.fixedAt = new Date().toISOString()
    return data
  }

  Object.assign(data, notAnswered, { fixedBy: null, fixedAt: null })
  const { totalDocs } = await req.payload.count({
    collection: ARTICLE_FLAGS_SLUG,
    where: {
      article: { equals: relationshipId(data.article ?? originalDoc?.article) },
      status: { equals: "open" },
    },
    overrideAccess: true,
    req,
  })
  if (totalDocs > 0) {
    throw new APIError(
      "This article is already flagged. Reload the page to see why.",
      409,
      null,
      true,
    )
  }
  return data
}
