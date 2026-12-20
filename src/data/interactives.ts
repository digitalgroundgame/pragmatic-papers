import { cache } from "react"

import { getPayloadClient } from "@/data/payload"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import type { Interactive } from "@/payload-types"
import {
  type ComposedOverview,
  findInteractiveBySlug,
  loadInteractiveOverview as loadOverview,
  loadInteractiveRegion as loadRegion,
  loadInteractiveSearchIndex as loadSearchIndex,
} from "@/plugins/interactives/load"
import type { SearchIndex } from "@/plugins/interactives/engine/search"
import type { DrilldownAsset } from "@/plugins/interactives/engine/types"
import type { WhipCountData } from "@/plugins/interactives/whip-count/model"
import {
  loadWhipCount as loadCount,
  whipCountUpdatedAt as countUpdatedAt,
} from "@/plugins/interactives/whip-count/load"
import type { Result } from "@/utilities/result"

export { loadInteractiveGeometry, loadInteractiveGeometryHash } from "@/plugins/interactives/load"

/**
 * The interactive at a slug, or null, which the page and every route under it answer with a
 * 404. Interactives are an experiment (Settings), so with it off in this environment there is
 * no interactive at any slug, and this one check closes them all.
 */
export const queryInteractiveBySlug = cache(async (slug: string): Promise<Interactive | null> => {
  if (!(await isExperimentEnabled("interactives"))) return null
  return findInteractiveBySlug(await getPayloadClient(), slug)
})

export const loadInteractiveOverview = async (
  interactive: Interactive,
): Promise<ComposedOverview | null> => loadOverview(await getPayloadClient(), interactive)

export const loadInteractiveRegion = async (
  interactive: Interactive,
  regionId: string,
): Promise<DrilldownAsset | null> => loadRegion(await getPayloadClient(), interactive, regionId)

export const loadInteractiveSearchIndex = async (
  interactive: Interactive,
): Promise<SearchIndex | null> => loadSearchIndex(await getPayloadClient(), interactive)

export const loadWhipCount = async (
  interactive: Pick<Interactive, "id">,
): Promise<Result<WhipCountData, string>> => loadCount(await getPayloadClient(), interactive)

export const whipCountUpdatedAt = async (
  interactive: Pick<Interactive, "id">,
): Promise<string | undefined> => countUpdatedAt(await getPayloadClient(), interactive)
