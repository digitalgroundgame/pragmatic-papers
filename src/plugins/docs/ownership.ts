import { isEditor } from "@/access/roles"
import type { Doc } from "@/payload-types"
import type { Access, CollectionBeforeChangeHook, Endpoint, Where } from "payload"

/**
 * Docs a person writes. Claude's docs follow the repo on each deploy, so nobody edits or
 * deletes them in the admin until an editor takes one over (`takeOverEndpoint`).
 */
export const PEOPLES_DOCS: Where = {
  or: [{ writtenByClaude: { equals: false } }, { writtenByClaude: { exists: false } }],
}

/** Editors change and delete the docs people write; Claude's are read-only. */
export const editorUnlessClaudes: Access = ({ req: { user } }) =>
  isEditor(user) ? PEOPLES_DOCS : false

/** A doc an editor makes in the admin is theirs. */
export const creditCreator: CollectionBeforeChangeHook<Doc> = ({ data, operation, req }) => {
  if (operation === "create" && !data.author && req.user?.collection === "users") {
    data.author = req.user.id
  }
  return data
}

/**
 * `POST /api/docs/:id/take-over`: an editor makes one of Claude's docs their own. They become
 * its author, so its byline names them, the admin unlocks it, and deploys stop
 * changing it. The published copy stays as it was, for them to rewrite.
 */
export const takeOverEndpoint: Endpoint = {
  path: "/:id/take-over",
  method: "post",
  handler: async (req) => {
    const { user } = req
    if (!user || user.collection !== "users" || !isEditor(user)) {
      return Response.json({ error: "Only editors can take over a doc." }, { status: 403 })
    }
    const id = req.routeParams?.id as string | undefined
    if (!id) return Response.json({ error: "Which doc?" }, { status: 400 })
    const doc = await req.payload
      .findByID({ collection: "docs", id, depth: 0, overrideAccess: true, req })
      .catch(() => null)
    if (!doc) return Response.json({ error: "No such doc." }, { status: 404 })
    if (!doc.writtenByClaude) {
      return Response.json({ error: "A person writes this doc already." }, { status: 409 })
    }
    await req.payload.update({
      collection: "docs",
      id: doc.id,
      data: { author: user.id, writtenByClaude: false },
      overrideAccess: true,
      req,
    })
    return Response.json({ id: doc.id, author: user.id })
  },
}
