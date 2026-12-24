import { APIError, type Endpoint } from "payload"

import { relationshipId } from "@/utilities/relationships"

import { worksOnArticle } from "../access"
import { ARTICLE_FLAGS_SLUG } from "../reasons"

const refuse = (message: string, status: number): APIError =>
  new APIError(message, status, null, true)

/**
 * `POST /api/article-flags/:id/ready`: one of the article's writers says it's ready for another
 * look, with an optional reply. An endpoint because writers can't update flags otherwise.
 */
export const readyEndpoint: Endpoint = {
  path: "/:id/ready",
  method: "post",
  handler: async (req) => {
    const flag = await req.payload.findByID({
      collection: ARTICLE_FLAGS_SLUG,
      id: String(req.routeParams?.id),
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    const article = relationshipId(flag?.article)
    if (!flag || article === null || !(await worksOnArticle(article, { req }))) {
      throw refuse("You can only answer a flag on your own article.", 403)
    }
    if (flag.status !== "open") {
      throw refuse("This flag is already closed. Reload the page.", 409)
    }
    if (flag.readyAt) {
      throw refuse("Someone already said this is ready. Reload the page to see.", 409)
    }

    const body = (await req.json?.().catch(() => null)) as { reply?: unknown } | null
    const reply = typeof body?.reply === "string" ? body.reply.trim() : ""
    const doc = await req.payload.update({
      collection: ARTICLE_FLAGS_SLUG,
      id: flag.id,
      data: {
        reply: reply || null,
        readyAt: new Date().toISOString(),
        readyBy: req.user?.id as number,
      },
      depth: 0,
      overrideAccess: true,
      req,
    })
    return Response.json({ doc })
  },
}
