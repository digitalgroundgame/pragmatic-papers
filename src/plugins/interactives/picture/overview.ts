import { escapeHTML } from "@/utilities/feedHTML"
import {
  DEFAULT_VIEWBOX,
  flipTransform,
  padViewBox,
  viewBoxAttr,
} from "@/plugins/interactives/engine/geometry"
import type { DrilldownAsset, SeatGroup } from "@/plugins/interactives/engine/types"

import { round } from "./svg"

/** A colour as a picture drawn without the page can paint it: a token's hex fallback. */
export function pictureColor(color: string): string {
  return /^var\(\s*--[\w-]+\s*,\s*(#[0-9a-f]{3,8})\s*\)$/i.exec(color)?.[1] ?? color
}

/** How a region is shaded: the seat group holding the most of its seats, or `null` on a tie. */
export type RegionShade = SeatGroup | null

/**
 * Each top-level region's shade from the profile's own seat groups: the group with the most
 * seats, or null where two lead together. Regions without seat counts are left out.
 */
export function regionShades(asset: DrilldownAsset): Map<string, RegionShade> {
  const seats = asset.payload?.seats
  const shades = new Map<string, RegionShade>()
  if (!seats) return shades
  for (const region of asset.payload?.regions ?? []) {
    if (region.parentId || !region.facts) continue
    const counts = seats.groups.map((group) => ({ group, n: Number(region.facts?.[group.fact]) }))
    const filled = counts.filter((c) => Number.isFinite(c.n) && c.n > 0)
    if (filled.length === 0) continue
    const top = Math.max(...filled.map((c) => c.n))
    const leaders = filled.filter((c) => c.n === top)
    shades.set(region.id, leaders.length === 1 ? leaders[0]!.group : null)
  }
  return shades
}

interface OverviewPicture {
  asset: DrilldownAsset
  /** A region's fill, by id; `null` draws it in `neutral`. */
  fill: (regionId: string) => string | null
  neutral: string
  /** The lines between regions. */
  border: string
  /** How wide the picture will be drawn, so the borders come out about 1.5 px. */
  width: number
}

/**
 * The overview map as one standalone SVG: each top-level region filled, and each inset that
 * stands in for one (Alaska for the Ninth) in its region's fill. Children inside a region and
 * decorative geometry are left out, as at this size they would only muddy the fills.
 */
export function overviewSVG({ asset, fill, neutral, border, width }: OverviewPicture): string {
  const raw = asset.viewBox ?? DEFAULT_VIEWBOX
  const vb = padViewBox(raw)
  const stroke = round((vb[2] / width) * 1.5)
  const shape = (d: string, regionId: string): string =>
    `<path d="${escapeHTML(d)}" fill="${escapeHTML(fill(regionId) ?? neutral)}"/>`
  const parents = asset.paths.filter((p) => p.id && !p.parentId)
  const insets = asset.paths.filter((p) => p.id && p.parentId && p.inset)
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBoxAttr(vb)}" preserveAspectRatio="xMidYMid meet">`,
    `<g${asset.flipY ? ` transform="${flipTransform(raw)}"` : ""} stroke="${escapeHTML(border)}" stroke-width="${stroke}" stroke-linejoin="round">`,
    ...parents.map((p) => shape(p.d, p.id!)),
    ...insets.map((p) => shape(p.d, p.parentId!)),
    "</g></svg>",
  ].join("")
}
