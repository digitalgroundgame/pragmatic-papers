import type { GlobalAfterChangeHook } from "payload"

import { isDeepStrictEqual } from "node:util"

import { revalidatePath, revalidateTag } from "next/cache"

import { purgeEdgeCache } from "@/hooks/purgeEdgeCache"
import type { SiteSetting } from "@/payload-types"

/** What cached pages are built from: all but the tabs whose settings are read per request. */
const cachedSettings = ({
  comments: _comments,
  likes: _likes,
  updatedAt: _updatedAt,
  createdAt: _createdAt,
  ...settings
}: Partial<SiteSetting>) => settings

export const revalidateSiteSettings: GlobalAfterChangeHook = ({
  doc,
  previousDoc,
  req: { payload, context },
}) => {
  if (
    !context.disableRevalidate &&
    !isDeepStrictEqual(cachedSettings(doc), cachedSettings(previousDoc ?? {}))
  ) {
    payload.logger.info(`Revalidating site settings`)
    revalidateTag("global_site-settings", "max")
    revalidatePath("/", "layout")
    // An experiment switch decides whether whole routes 404 and which links render, so
    // Cloudflare's cached copies are wrong the moment it flips.
    purgeEdgeCache(payload.logger, "site settings saved")
  }

  return doc
}
