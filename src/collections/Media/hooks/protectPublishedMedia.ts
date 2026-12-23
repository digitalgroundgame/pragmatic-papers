import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type PayloadRequest,
  type RequestContext,
} from "payload"
import { mediaReferencesInRequest } from "../references/collectMediaReferences"
import { describeRefusal } from "../references/labels"

/**
 * Set on a delete's `context` to delete media even while published content uses it.
 * Only for clearing everything at once, as the seed does, where the content that uses
 * the media is about to go too.
 */
export const DELETE_MEDIA_IN_USE = "deleteMediaInUse"

async function refuseIfInUse(
  context: RequestContext,
  id: number | string,
  req: PayloadRequest,
  action: string,
): Promise<void> {
  if (context[DELETE_MEDIA_IN_USE]) return

  const { payload } = req
  const refs = await mediaReferencesInRequest(req, id)

  if (refs.length > 0) {
    payload.logger.warn(
      { refs, mediaId: id },
      `Media ${action} blocked — in use in published content`,
    )

    throw new APIError(describeRefusal(refs), 400, null, true)
  }
}

export const protectPublishedMedia: CollectionBeforeDeleteHook = async ({ context, id, req }) => {
  await refuseIfInUse(context, id, req, "deletion")
}

/**
 * Moving media to the trash is an update, so `protectPublishedMedia` doesn't run, and a
 * trashed file drops out of every page that shows it as if it were deleted. Refuses it the
 * same way while published content uses it.
 */
export const protectPublishedMediaFromTrash: CollectionBeforeChangeHook = async ({
  context,
  data,
  operation,
  originalDoc,
  req,
}) => {
  const original = originalDoc as { id?: number | string; deletedAt?: string | null } | undefined
  if (operation !== "update" || original?.id == null || data.deletedAt == null) return data
  // Already in the trash: nothing changes for readers.
  if (original.deletedAt != null) return data
  await refuseIfInUse(context, original.id, req, "trashing")
  return data
}
