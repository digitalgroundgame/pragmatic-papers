import type { Access, CollectionBeforeOperationHook, CollectionSlug, FieldAccess } from "payload"

import { isRecord } from "./isRecord"

/**
 * Starts a new document's `field` from what the person creating it chose in their account's
 * `userField`. A value the request sends wins, and a copy keeps its source's.
 */
export const startWithUsersDefault =
  ({
    field,
    userField,
    usersSlug,
  }: {
    field: string
    userField: string
    usersSlug: CollectionSlug
  }): CollectionBeforeOperationHook =>
  async ({ args, operation, req }) => {
    if (operation !== "create" || req.user?.collection !== usersSlug) return args
    const { data, duplicateFromID } = args as { data?: unknown; duplicateFromID?: unknown }
    if (duplicateFromID !== undefined && duplicateFromID !== null) return args
    const sent = isRecord(data) ? data : {}
    if (sent[field] !== undefined) return args

    const user: unknown = await req.payload.findByID({
      collection: usersSlug,
      id: req.user.id,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
      req,
    })
    const chosen = isRecord(user) ? user[userField] : undefined
    if (chosen === undefined || chosen === null) return args
    return { ...args, data: { ...sent, [field]: chosen } }
  }

/** Access to such a `userField`: someone's own, or anyone's for `admins`. */
export const ownDefault =
  (admins: Access): FieldAccess =>
  async ({ id, req }) =>
    (req.user != null && String(req.user.id) === String(id)) || (await admins({ req })) === true
