import type { Metadata } from "next"

import type { Interactive } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"

import type { ComposedOverview } from "./load"
import { CARD_SIZE } from "@/charts/picture/CardFrame"

/**
 * The drilldown card's path. Its query changes with the data's date, so a platform that keeps
 * images by URL fetches a new one when a newer snapshot is published.
 */
export const drilldownImagePath = (slug: string, generatedAt: string): string =>
  `/next/interactives/${encodeURIComponent(slug)}/image?v=${encodeURIComponent(generatedAt)}`

/**
 * A drilldown page's link preview: the generated card (`DrilldownCard`), unless an editor
 * picked a meta image on the SEO tab, which stands. Without data to draw, the page's metadata
 * stands as it is.
 */
export function drilldownMeta(
  meta: Metadata,
  interactive: Pick<Interactive, "title" | "meta">,
  slug: string,
  composed: Pick<ComposedOverview, "generatedAt"> | null,
): Metadata {
  if (!composed || interactive.meta?.image) return meta
  const image = {
    url: `${getSiteURL()}${drilldownImagePath(slug, composed.generatedAt)}`,
    alt: `${interactive.title}: the map, shaded by who holds the most seats in each region.`,
    ...CARD_SIZE,
  }
  return {
    ...meta,
    openGraph: { ...meta.openGraph, images: [image] },
    twitter: { ...meta.twitter, card: "summary_large_image", images: [image] },
  }
}
