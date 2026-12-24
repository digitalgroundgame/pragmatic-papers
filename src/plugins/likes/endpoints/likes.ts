import type { Endpoint, PayloadRequest } from "payload"

import { LIKES_PATH } from "../constants"
import { isPublished, readLikes, setLike } from "../likes"
import type { ResolvedLikesConfig } from "../types"

const headers = { "Cache-Control": "private, no-store" }

const answer = (message: string, status: number) => Response.json({ message }, { status, headers })

/** The published article a request names, or null, which also answers while likes are off. */
async function likeable(req: PayloadRequest, config: ResolvedLikesConfig): Promise<number | null> {
  const id = Number(req.routeParams?.id)
  if (!Number.isSafeInteger(id) || id <= 0) return null
  if (!(await config.enabled(req.payload))) return null
  return (await isPublished(id, config, req)) ? id : null
}

/**
 * `GET /api/likes/:id`: how many people like a published article, and whether the person
 * asking does. `POST` with `{ liked }` likes it or takes the like back, for someone signed in,
 * and answers the same. Neither is cached, so the article stays one cached copy for everyone.
 */
export const likesEndpoints = (config: ResolvedLikesConfig): Endpoint[] => [
  {
    path: `${LIKES_PATH}/:id`,
    method: "get",
    handler: async (req) => {
      const article = await likeable(req, config)
      if (article === null) return answer("Not Found", 404)
      const user = await config.currentUser(req)
      return Response.json(await readLikes(user, article, config, req), { headers })
    },
  },
  {
    path: `${LIKES_PATH}/:id`,
    method: "post",
    handler: async (req) => {
      const article = await likeable(req, config)
      if (article === null) return answer("Not Found", 404)
      const user = await config.currentUser(req)
      if (!user) return answer("Sign in first.", 401)
      const body = (await req.json?.().catch(() => null)) as { liked?: unknown } | null
      if (typeof body?.liked !== "boolean") return answer("Say whether it's liked.", 400)

      await setLike(user, article, body.liked, req)
      return Response.json(await readLikes(user, article, config, req), { headers })
    },
  },
]
