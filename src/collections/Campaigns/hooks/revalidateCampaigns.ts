import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, Payload } from "payload"

import { revalidatePath, revalidateTag } from "next/cache"

import { purgeEdgeCache } from "@/hooks/purgeEdgeCache"
import type { Campaign } from "@/payload-types"
import { isVisible, readersChange } from "@/utilities/readersCopy"

import { CAMPAIGNS_TAG } from "../options"

// The layout hands every page the running campaigns.
function revalidateEveryPage(payload: Payload, reason: string): void {
  payload.logger.info(`Revalidating every page (${reason})`)
  revalidateTag(CAMPAIGNS_TAG, "max")
  revalidatePath("/", "layout")
  purgeEdgeCache(payload.logger, reason)
}

export const revalidateCampaigns: CollectionAfterChangeHook<Campaign> = async (args) => {
  const { doc, req } = args
  if (req.context.disableRevalidate) return doc
  const change = await readersChange(args)
  if (change) {
    revalidateEveryPage(
      req.payload,
      `campaign ${doc.id} ${change.after ? "published" : "unpublished"}`,
    )
  }
  return doc
}

export const revalidateCampaignsDelete: CollectionAfterDeleteHook<Campaign> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate && isVisible(doc)) {
    revalidateEveryPage(payload, `campaign ${doc.id} deleted`)
  }
  return doc
}
