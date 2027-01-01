import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, Payload } from "payload"

import { revalidatePath, revalidateTag } from "next/cache"

import { purgeEdgeCache } from "@/hooks/purgeEdgeCache"
import type { Campaign } from "@/payload-types"
import { isVisible, readersChange, readersCopyOf } from "@/utilities/readersCopy"

import { CAMPAIGNS_TAG } from "../options"

// The layout hands every page the running campaigns.
function revalidateEveryPage(payload: Payload, reason: string): void {
  payload.logger.info(`Revalidating every page (${reason})`)
  try {
    revalidateTag(CAMPAIGNS_TAG, "max")
    revalidatePath("/", "layout")
  } catch (err) {
    // Next throws outside a request, which would undo a scheduled start or stop.
    payload.logger.warn({ err }, `Couldn't revalidate Next's cache (${reason})`)
  }
  purgeEdgeCache(payload.logger, reason)
}

export const revalidateCampaigns: CollectionAfterChangeHook<Campaign> = async (args) => {
  const { doc, previousDoc, req } = args
  if (req.context.disableRevalidate) return doc
  const change = await readersChange(args)
  if (change) {
    revalidateEveryPage(
      req.payload,
      `campaign ${doc.id} ${change.after ? "published" : "unpublished"}`,
    )
  } else if (
    previousDoc?._order &&
    previousDoc._order !== doc._order &&
    isVisible(await readersCopyOf(req, "campaigns", doc.id))
  ) {
    // Dragging one with unpublished changes saves a draft, but the order is for readers now.
    revalidateEveryPage(req.payload, `campaign ${doc.id} moved`)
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
