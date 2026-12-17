import type { Access, Where } from "payload"
import { isAdmin, isStaff } from "./roles"

/**
 * Delete access for a collection with `trash: true`. Payload asks `delete` both to move a
 * document to the trash (it hands `data.deletedAt`) and to delete one for good (no `data`).
 * Whoever `access` lets delete may move a document to the trash; only admins delete for
 * good (`isAdmin`: admins and chief editors), from the list or by emptying the trash, and
 * then only what `access` allows them.
 */
export const trashOrAdmin =
  (access: Access): Access =>
  (args) => {
    const trashing = args.data?.deletedAt != null
    if (!trashing && !isAdmin(args.req.user)) return false
    return access(args)
  }

const NOT_TRASHED: Where = { deletedAt: { exists: false } }

/**
 * Read access for a collection with `trash: true`. Staff read what `access` lets them,
 * trashed or not, so the Trash view works. Everyone else never reads a trashed document,
 * even by asking for `?trash=true`.
 */
export const hideTrashFromReaders =
  (access: Access): Access =>
  async (args) => {
    const result = await access(args)
    if (result === false || isStaff(args.req.user)) return result
    return result === true ? NOT_TRASHED : { and: [result, NOT_TRASHED] }
  }
