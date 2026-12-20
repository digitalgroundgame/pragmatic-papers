import { draftMode } from "next/headers"

import { loadInteractiveRegion, queryInteractiveBySlug } from "@/data/interactives"
import { INTERACTIVE_DATA_CACHE_CONTROL } from "@/utilities/cacheControl"

interface Args {
  params: Promise<{ slug: string; regionId: string }>
}

/**
 * The records one drillable region owns, composed on the server from the code-owned profile
 * and the published snapshot. Its shapes are served separately, from a URL that carries their
 * own hash, because they change only when the map is reprojected while this changes whenever
 * the sync finds something new.
 *
 * The client's `AssetLoader` reads both as JSON and puts them back together; the page emits a
 * prefetch link for each so a crawler that follows same-origin references captures a working
 * archive.
 */
export async function GET(_req: Request, { params }: Args): Promise<Response> {
  const { slug, regionId } = await params
  const interactive = await queryInteractiveBySlug(slug)
  if (!interactive) return Response.json({ error: "not found" }, { status: 404 })
  const asset = await loadInteractiveRegion(interactive, regionId)
  if (!asset) return Response.json({ error: "not found" }, { status: 404 })
  const { isEnabled: draft } = await draftMode()
  return Response.json(asset, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // The composed asset is cached server-side by tag; this only tells the browser and a
      // CDN how long to hold it. Drafts are never held.
      "Cache-Control": draft ? "no-store" : INTERACTIVE_DATA_CACHE_CONTROL,
    },
  })
}
