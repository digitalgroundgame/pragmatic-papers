import {
  Forbidden,
  type CollectionBeforeOperationHook,
  type PayloadRequest,
  type Where,
} from "payload"
import { isEditor } from "@/access/roles"
import type { Article } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

async function isLive(req: PayloadRequest, id: number | string | null): Promise<boolean> {
  if (id === null) return false
  const current = await req.payload.findByID({
    collection: "articles",
    id,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
    select: { _status: true },
  })
  return current?._status === "published"
}

/** Whether any live article (published, out of the trash) matches a bulk update's `where`. */
async function anyLive(req: PayloadRequest, where: Where | undefined): Promise<boolean> {
  const { docs } = await req.payload.find({
    collection: "articles",
    where: { and: [...(where ? [where] : []), { _status: { equals: "published" } }] },
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: true,
    req,
    select: {},
  })
  return docs.length > 0
}

interface TrashData {
  deletedAt?: string | null
  _status?: "draft" | "published" | null
}

/**
 * Moving to the trash sets `deletedAt`. Restoring clears it, with `trash: true` so the update
 * can find trashed documents, as the Trash view's Restore does. An ordinary save may send the
 * hidden `deletedAt` field as null, but can't reach a trashed article.
 */
const isTrashOrRestore = (data: TrashData | undefined, trash: boolean | undefined): boolean =>
  data?.deletedAt != null || (trash === true && data != null && "deletedAt" in data)

/**
 * Only editors change what readers see of a live article. A writer may save drafts of an
 * article they created or are credited on, which `isDraftOrEditor` allows, but any update
 * that isn't a draft save writes the live article: with `_status: "draft"` it unpublishes
 * it, and with no `_status` it changes it in place. Access can't tell either from a draft
 * save, because only the operation knows `draft`. Restoring an older draft version over
 * the live article unpublishes it too. Deleting a live article is refused to writers by
 * `canDeleteArticle`, and moving one to the trash here, since Payload checks that against the
 * latest version, which an autosave makes a draft. A copy takes its source's `_status`, which `canCreateArticle` can't
 * see (it's handed the request's data, not the source), so a writer's copy is saved as a draft.
 */
export const onlyEditorsChangeLiveArticles: CollectionBeforeOperationHook = async ({
  args,
  operation,
  req,
}) => {
  const { draft, duplicateFromID, id, overrideAccess } = args as {
    draft?: boolean
    duplicateFromID?: number | string | null
    id?: number | string
    overrideAccess?: boolean
  }
  if (overrideAccess) return args
  if (!req.user || isEditor(req.user)) return args

  // A trashed article isn't live, so a writer may trash or restore their own (update and
  // delete access decide which are theirs) as long as none is live: trashing a live article
  // takes it down, and restoring one as it was, without `_status: "draft"`, puts it back up.
  // The Trash view moves and restores in bulk, so these are checked against the `where`,
  // and `draft` doesn't skip the check.
  const { data, trash, where } = args as { data?: TrashData; trash?: boolean; where?: Where }
  if (operation === "update" && isTrashOrRestore(data, trash)) {
    if (data?.deletedAt == null && data?._status !== "draft") throw new Forbidden(req.t)
    const live = id === undefined ? await anyLive(req, where) : await isLive(req, id)
    if (live) throw new Forbidden(req.t)
    return args
  }

  if (draft) return args

  if (operation === "restoreVersion" && id !== undefined) {
    // Restoring a draft version, unless restored as a draft, writes it over the live article.
    const version = await req.payload.findVersionByID({
      collection: "articles",
      id: String(id),
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    if (!version || version.version._status === "published") return args
    if (await isLive(req, relationshipId(version.parent as Article | number)))
      throw new Forbidden(req.t)
    return args
  }

  if (operation === "create" && duplicateFromID !== undefined && duplicateFromID !== null) {
    return { ...args, draft: true }
  }

  if (operation !== "update") return args

  // Any other bulk update can't be checked one article at a time here, so a writer gets none.
  if (id === undefined) throw new Forbidden(req.t)

  if (await isLive(req, id)) throw new Forbidden(req.t)
  return args
}
