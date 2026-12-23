import { APIError, type CollectionBeforeChangeHook } from "payload"

import type { ArticleFlag } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import { ARTICLE_FLAGS_SLUG } from "../reasons"

/** Records who flagged an article and who fixed it, and keeps an article to one open flag. */
export const trackFlagStatus: CollectionBeforeChangeHook<ArticleFlag> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation === "create") data.flaggedBy = (req.user?.id as number | undefined) ?? null

  const status = data.status ?? originalDoc?.status ?? "open"
  if (status === originalDoc?.status) return data

  if (status === "fixed") {
    data.fixedBy = (req.user?.id as number | undefined) ?? null
    data.fixedAt = new Date().toISOString()
    return data
  }

  data.fixedBy = null
  data.fixedAt = null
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
