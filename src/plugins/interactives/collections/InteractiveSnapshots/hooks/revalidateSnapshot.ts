import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from "payload"

import type { InteractiveSnapshot } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import type { InteractivesPluginConfig } from "../../../types"
import { interactivePaths, interactiveTag } from "../tag"

type OnReadersChange = InteractivesPluginConfig["onReadersChange"]

/**
 * The interactive's page, for the Worker to purge. Null, so the Worker purges every page,
 * when the interactive can't be read.
 */
async function interactivePagePath(
  snapshot: InteractiveSnapshot,
  interactiveId: number | string,
  req: PayloadRequest,
): Promise<string | null> {
  const given = typeof snapshot.interactive === "object" ? snapshot.interactive?.slug : null
  if (given) return interactivePaths(given)[0]!
  try {
    // In the save's transaction, so an interactive created alongside the snapshot is found.
    const interactive = await req.payload.findByID({
      req,
      collection: "interactives",
      id: interactiveId,
      depth: 0,
      select: { slug: true },
    })
    return interactive.slug ? interactivePaths(interactive.slug)[0]! : null
  } catch {
    return null
  }
}

/**
 * A snapshot reaches readers only when published, so that is the only transition worth
 * dropping caches for: a new published version, or a published one being unpublished.
 * Drafts written by the sync change nothing a reader sees.
 *
 * No revalidatePath: /interactives/[slug] calls draftMode(), so it's always rendered
 * per-request and never holds a Full Route Cache entry to purge. Forcing a regeneration of
 * it outside a real request throws DynamicServerError (no cookies to read draftMode from),
 * which surfaces as a crash to whichever visitor's request lands during that regeneration.
 */
async function revalidate(
  onReadersChange: OnReadersChange,
  snapshot: InteractiveSnapshot,
  req: PayloadRequest,
): Promise<void> {
  const interactiveId = relationshipId(snapshot.interactive)
  if (interactiveId == null) return
  onReadersChange(req.payload.logger, `interactive ${interactiveId} snapshot`, {
    tags: [interactiveTag(interactiveId)],
    purgeOnly: [await interactivePagePath(snapshot, interactiveId, req)],
  })
}

export const revalidateSnapshot = (
  onReadersChange: OnReadersChange,
): CollectionAfterChangeHook<InteractiveSnapshot> =>
  async function revalidateOnChange({ doc, previousDoc, req }) {
    if (req.context.disableRevalidate) return doc
    const wasPublished = previousDoc?._status === "published"
    const isPublished = doc._status === "published"
    if (isPublished || wasPublished) await revalidate(onReadersChange, doc, req)
    return doc
  }

export const revalidateSnapshotDelete = (
  onReadersChange: OnReadersChange,
): CollectionAfterDeleteHook<InteractiveSnapshot> =>
  async function revalidateOnDelete({ doc, req }) {
    if (!req.context.disableRevalidate) await revalidate(onReadersChange, doc, req)
    return doc
  }
