import type { CollectionSlug, Endpoint } from "payload"

import { COMMENTING_FIELD, commentingOf } from "../commenting"
import { COMMENTS_SLUG } from "../constants"
import type { ResolvedCommentsConfig } from "../types"
import { notFound, parseId } from "./thread"

/**
 * `GET /api/comments/count/:id`: how many published comments a document has, for a page to
 * show before its thread loads. 404 wherever the thread is.
 */
export const countEndpoint = (config: ResolvedCommentsConfig): Endpoint => ({
  path: "/count/:id",
  method: "get",
  handler: async (req) => {
    if (!(await config.enabled({ payload: req.payload }))) return notFound()
    const id = parseId(req, req.routeParams?.id)
    if (id === null) return notFound()

    const [target, { totalDocs }] = await Promise.all([
      req.payload.findByID({
        collection: config.targetSlug,
        id,
        depth: 0,
        draft: false,
        overrideAccess: false,
        disableErrors: true,
        select: { [COMMENTING_FIELD]: true },
      }),
      req.payload.count({
        collection: COMMENTS_SLUG as CollectionSlug,
        where: { target: { equals: id }, status: { equals: "published" } },
        overrideAccess: true,
        req,
      }),
    ])
    if (!target || commentingOf(target) === "off") return notFound()
    return Response.json({ count: totalDocs }, { headers: { "Cache-Control": "no-store" } })
  },
})
