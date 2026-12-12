import type { CollectionBeforeChangeHook } from "payload"
import type { Volume } from "@/payload-types"

/**
 * Records who created the volume: the chief editor who made it holds its byline. Only a create
 * by a signed-in user sets it; `createdBy` can't be updated afterwards (its field access refuses).
 */
export const setCreatedBy = (
  args: Parameters<CollectionBeforeChangeHook<Volume>>[0],
): Partial<Volume> | void => {
  const { req, operation, data } = args
  if (operation === "create" && req.user) {
    data.createdBy = req.user.id
    return data
  }
}
