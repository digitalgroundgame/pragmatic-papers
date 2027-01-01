import type { Payload, PayloadRequest } from "payload"

import { DEFAULT_SITE_NAME } from "@/utilities/siteName"

/**
 * The site's name, for code the Payload config itself imports (hooks, emails, plugin options),
 * where `getSiteName`'s `@/data` import would loop back into the config.
 */
export async function siteNameOf({
  payload,
  req,
}: {
  payload: Payload
  req?: PayloadRequest
}): Promise<string> {
  const { general } = await payload.findGlobal({
    slug: "site-settings",
    depth: 0,
    overrideAccess: true,
    req,
  })
  return general?.siteName || DEFAULT_SITE_NAME
}
