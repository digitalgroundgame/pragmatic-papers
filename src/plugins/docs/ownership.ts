import { isEditor } from "@/access/roles"
import type { Doc } from "@/payload-types"
import type {
  Access,
  CollectionBeforeChangeHook,
  Endpoint,
  FieldAccess,
  PayloadRequest,
  Where,
} from "payload"

import { dismissRepoChanges, readBaseline, saveBaseline } from "./repoChanges"

/**
 * Docs a person writes. Synced docs follow the repo on each deploy, so nobody edits them in the
 * admin until an editor takes one over (`takeOverEndpoint`).
 */
export const PEOPLES_DOCS: Where = {
  or: [{ syncedFromRepo: { equals: false } }, { syncedFromRepo: { exists: false } }],
}

/**
 * Who a doc is credited to and whether the repo writes it change only through the sync, Take
 * over and `creditCreator`, never an update or a version restore, so nobody hands a doc to the
 * repo or to someone else by hand.
 */
export const repoFieldsLocked: FieldAccess = () => false

/** Editors change the docs people write; synced ones are read-only. */
export const editorUnlessSynced: Access = ({ req: { user } }) =>
  isEditor(user) ? PEOPLES_DOCS : false

/**
 * Editors also delete the synced docs the repo dropped. The sync leaves those as drafts, and
 * publishes every synced doc it still has, so a synced draft is one it no longer has.
 */
export const editorUnlessPublishedSync: Access = ({ req: { user } }) =>
  isEditor(user) ? { or: [PEOPLES_DOCS, { _status: { equals: "draft" } }] } : false

/**
 * A doc an editor makes in the admin is theirs, a duplicate of a synced doc included: the sync
 * creates docs with no user on the request, so anything made with one isn't synced.
 */
export const creditCreator: CollectionBeforeChangeHook<Doc> = ({ data, operation, req }) => {
  if (operation === "create" && req.user?.collection === "users") {
    data.author = req.user.id
    data.syncedFromRepo = false
    data.sourceHash = null
  }
  return data
}

/**
 * `POST /api/docs/:id/take-over`: an editor makes a synced doc their own. They become
 * its author, so its byline names them, the admin unlocks it, and deploys stop
 * changing it. The published copy stays as it was, for them to rewrite. The repo's copy is kept,
 * so later deploys can show them what the repo changed since (`trackRepoChanges`).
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
    if (!doc.syncedFromRepo) {
      return Response.json({ error: "A person writes this doc already." }, { status: 409 })
    }
    await req.payload.update({
      collection: "docs",
      id: doc.id,
      // Without its hash, the sync can't take it for a seeded draft if it's unpublished later.
      data: { author: user.id, syncedFromRepo: false, sourceHash: null },
      overrideAccess: true,
      req,
    })
    // Loaded here, not at the top: the collection config reaches the browser through stories.
    const { repoSource } = await import("./repoSource")
    const source = await repoSource(doc.slug).catch(() => null)
    if (source !== null) await saveBaseline(req.payload, doc.slug, { source })
    return Response.json({ id: doc.id, author: user.id })
  },
}

/** The doc an editor asks about by id, or the response that says why not. */
async function editorsDoc(req: PayloadRequest): Promise<{ slug: string } | Response> {
  const { user } = req
  if (!user || user.collection !== "users" || !isEditor(user)) {
    return Response.json({ error: "Only editors can see a doc's repo changes." }, { status: 403 })
  }
  const id = req.routeParams?.id as string | undefined
  if (!id) return Response.json({ error: "Which doc?" }, { status: 400 })
  const doc = await req.payload
    .findByID({ collection: "docs", id, depth: 0, overrideAccess: true, req })
    .catch(() => null)
  return doc ? { slug: doc.slug } : Response.json({ error: "No such doc." }, { status: 404 })
}

/** `GET /api/docs/:id/repo-changes`: what the repo changed in a doc since it was taken over. */
export const repoChangesEndpoint: Endpoint = {
  path: "/:id/repo-changes",
  method: "get",
  handler: async (req) => {
    const doc = await editorsDoc(req)
    if (doc instanceof Response) return doc
    const baseline = await readBaseline(req.payload, doc.slug)
    const changes = baseline?.changes
    return Response.json({ changes: changes ? { since: changes.since, diff: changes.diff } : null })
  },
}

/**
 * `POST /api/docs/:id/repo-changes/dismiss` with `{ diff }`, the changes the editor was shown:
 * they've seen them, so stop showing them. 409 when a deploy has changed them since.
 */
export const dismissRepoChangesEndpoint: Endpoint = {
  path: "/:id/repo-changes/dismiss",
  method: "post",
  handler: async (req) => {
    const doc = await editorsDoc(req)
    if (doc instanceof Response) return doc
    const body = (await req.json?.().catch(() => null)) as { diff?: unknown } | null
    if (typeof body?.diff !== "string") {
      return Response.json({ error: "Which changes?" }, { status: 400 })
    }
    const result = await dismissRepoChanges(req.payload, doc.slug, body.diff)
    if (result === "stale") {
      return Response.json(
        { error: "The repo changed this doc again since you opened it." },
        { status: 409 },
      )
    }
    return Response.json({ dismissed: result === "dismissed" })
  },
}
