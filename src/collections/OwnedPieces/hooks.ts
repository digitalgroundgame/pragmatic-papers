import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  ValidationError,
} from "payload"

import { relationshipId } from "@/utilities/relationships"

/** Fills in when and by whom a piece was given, and taken back. */
export const recordOwnership: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  const was = operation === "update" && originalDoc?.revoked === true
  const starts = operation === "create" ? !data.revoked : was && data.revoked === false
  const { user, piece, source } = { ...originalDoc, ...data }
  if (starts && source === "given") {
    const { totalDocs } = await req.payload.count({
      collection: "owned-pieces",
      where: {
        and: [
          { user: { equals: relationshipId(user) } },
          { piece: { equals: relationshipId(piece) } },
          { source: { equals: "given" } },
          { revoked: { not_equals: true } },
        ],
      },
      overrideAccess: true,
      req,
    })
    if (totalDocs) {
      throw new ValidationError({
        collection: "owned-pieces",
        errors: [{ path: "piece", message: "They've already been given this piece." }],
      })
    }
  }

  if (operation === "create") {
    // Null is a date nobody knows.
    if (data.givenAt === undefined) data.givenAt = new Date().toISOString()
    if (source === "given" && data.givenBy === undefined) data.givenBy = req.user?.id
  }

  if (data.revoked && !was) {
    data.revokedAt = new Date().toISOString()
    data.revokedBy = req.user?.id ?? null
  } else if (data.revoked === false && was) {
    data.revokedAt = null
    data.revokedBy = null
    data.revokedReason = null
  }
  return data
}

/** On Users: what someone had goes with their account. */
export const deleteOwnedPieces: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: "owned-pieces",
    where: { user: { equals: id } },
    overrideAccess: true,
    req,
  })
}

/** On Cards: a piece a reader has stays, even one that was taken back from them. */
export const keepOwnedPieces: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const { totalDocs } = await req.payload.count({
    collection: "owned-pieces",
    where: { piece: { equals: id } },
    overrideAccess: true,
    req,
  })
  if (totalDocs) {
    throw new APIError(
      "Readers have this piece, so it can't be deleted. Set it to Not out yet to take it off their cards.",
      409,
      undefined,
      true,
    )
  }
}
