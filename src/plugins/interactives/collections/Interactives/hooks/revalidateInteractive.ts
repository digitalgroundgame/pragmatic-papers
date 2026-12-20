import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload"

import type { Interactive } from "@/payload-types"
import { readersChange } from "@/utilities/readersCopy"

import type { InteractivesPluginConfig } from "../../../types"
import { interactivePaths, interactiveTag } from "../../InteractiveSnapshots/tag"

type OnReadersChange = InteractivesPluginConfig["onReadersChange"]

// No revalidatePath here: /interactives/[slug] calls draftMode(), so it is always rendered
// per-request (Next never gives it a Full Route Cache entry to purge). revalidatePath on a
// route like that forces Next to regenerate it outside of any real request — no cookies, no
// draftMode() — which throws DynamicServerError (digest DYNAMIC_SERVER_USAGE) and surfaces as
// a crash to whichever visitor's request lands during that regeneration. revalidateTag is the
// only invalidation this page's data actually needs (see loadInteractiveOverview's unstable_cache).
export const revalidateInteractive = (
  onReadersChange: OnReadersChange,
): CollectionAfterChangeHook<Interactive> =>
  async function revalidateOnChange(args) {
    const { doc, req } = args
    if (req.context.disableRevalidate) return doc
    const change = await readersChange(args)
    if (!change) return doc
    const { before, after } = change
    const { payload } = req
    if (after) {
      onReadersChange(payload.logger, `interactive ${doc.slug}`, {
        tags: [interactiveTag(doc.id), "interactives-sitemap"],
        purgeOnly: interactivePaths(doc.slug),
      })
    }
    // Unpublished, or the slug moved: the sitemap must stop naming it (or must name the new
    // slug instead).
    if (before?.slug && (!after || before.slug !== after.slug)) {
      onReadersChange(payload.logger, `interactive ${before.slug}`, {
        tags: [interactiveTag(doc.id), "interactives-sitemap"],
        purgeOnly: interactivePaths(before.slug),
      })
    }
    return doc
  }

export const revalidateInteractiveDelete = (
  onReadersChange: OnReadersChange,
): CollectionAfterDeleteHook<Interactive> =>
  function revalidateOnDelete({ doc, req: { payload, context } }) {
    if (!context.disableRevalidate) {
      onReadersChange(payload.logger, `interactive ${doc.slug} deleted`, {
        tags: [interactiveTag(doc.id), "interactives-sitemap"],
        purgeOnly: interactivePaths(doc.slug),
      })
    }
    return doc
  }
