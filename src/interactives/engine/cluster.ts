/**
 * Laying out the courts that have no territory.
 *
 * Most seat blocks are placed by an anchor in the map's own units, which is right for a block
 * that belongs to a shape: it moves with the coastline it sits on, at whatever size the map is
 * drawn. The Supreme Court has no coastline. Neither do the Court of International Trade, the
 * Court of Federal Claims or the Federal Circuit, and the four of them are read together — so
 * what matters is their distance from each other, not their distance from Virginia.
 *
 * A block is a constant size in CSS px and an anchor is in map units, so a gap written as an
 * anchor difference is only correct at the width it was measured at. Below it the map shrinks,
 * the blocks do not, and the four close up and overlap. The gaps here are px for that reason,
 * converted at the scale of the moment; only where the group as a whole hangs is in map units.
 *
 * Everything below is arithmetic on boxes, so it can be tested without a map.
 */
import type { SeatCluster } from "./types"

/** Between members of a cluster, in CSS px, when the profile does not say. */
export const CLUSTER_GAP_PX = 12
/** Between a frame-placed cluster and the edge of the frame, in CSS px, likewise. */
export const CLUSTER_INSET_PX = 10

export type ClusterAlign = "left" | "center" | "right"

/** One member's rendered extent. Units are the caller's, and the gaps must match them. */
export interface ClusterBox {
  readonly id: string
  readonly width: number
  readonly height: number
}

export interface ClusterSpacing {
  /** Between members along a row. */
  readonly gap: number
  /** Between one row and the next. */
  readonly rowGap: number
  /** How a row narrower than the widest one is placed against it. */
  readonly align: ClusterAlign
}

export interface ClusterPlacement {
  /** Each member's top-left, in a frame whose origin is the group's own top-left. */
  readonly at: ReadonlyMap<string, readonly [number, number]>
  readonly width: number
  readonly height: number
}

/**
 * Place rows of boxes, top row first, each row left to right.
 *
 * Rows are as wide as they need to be and the group is as wide as its widest row; a narrower
 * row is aligned against that. Members of a row are centred on each other, so a court with
 * four seats and one with sixteen sit on the same middle rather than the same top edge.
 */
export function layoutCluster(
  rows: readonly (readonly ClusterBox[])[],
  spacing: ClusterSpacing,
): ClusterPlacement {
  const filled = rows.filter((row) => row.length > 0)
  const widths = filled.map(
    (row) => row.reduce((sum, b) => sum + b.width, 0) + spacing.gap * (row.length - 1),
  )
  const heights = filled.map((row) => row.reduce((tall, b) => Math.max(tall, b.height), 0))
  const width = widths.reduce((w, row) => Math.max(w, row), 0)
  const at = new Map<string, readonly [number, number]>()
  let y = 0
  filled.forEach((row, i) => {
    const slack = width - widths[i]!
    let x = spacing.align === "left" ? 0 : spacing.align === "right" ? slack : slack / 2
    const tall = heights[i]!
    for (const box of row) {
      at.set(box.id, [x, y + (tall - box.height) / 2])
      x += box.width + spacing.gap
    }
    y += tall + spacing.rowGap
  })
  const height = heights.reduce((h, row) => h + row, 0) + spacing.rowGap * (filled.length - 1)
  return { at, width, height: filled.length > 0 ? height : 0 }
}

/** Which cluster a block belongs to. At most one: the first mention is the one that counts. */
export function clusterOf(
  clusters: readonly SeatCluster[] | undefined,
  regionId: string,
): SeatCluster | null {
  for (const cluster of clusters ?? [])
    if (cluster.rows.some((row) => row.includes(regionId))) return cluster
  return null
}

/** The block a drag on this one moves: a cluster travels whole, from its anchor member. */
export function dragTarget(clusters: readonly SeatCluster[] | undefined, regionId: string): string {
  return clusterOf(clusters, regionId)?.anchor ?? regionId
}

/**
 * A drawn member: its measured box, and how far that box's top-left sits from the anchor it
 * was drawn at. The offset doesn't change when the block moves.
 */
export interface MeasuredMember {
  readonly box: ClusterBox
  readonly offX: number
  readonly offY: number
}

/**
 * Where each member's anchor goes, in screen units (Y down), so the group hangs from the
 * anchor member's own position at `origin`. A group the anchor would push off the frame is
 * pulled back inside it, `edgeMargin` px from the edge; one wider than the frame has room for
 * stays at the near edge rather than folding inside out.
 */
export function placeCluster(
  cluster: SeatCluster,
  members: ReadonlyMap<string, MeasuredMember>,
  origin: readonly [number, number],
  frame: { readonly render: readonly number[]; readonly unitsPerPx: number },
): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>()
  const anchorBox = members.get(cluster.anchor)
  if (!anchorBox) return out
  const { unitsPerPx } = frame
  const gap = (cluster.gap ?? CLUSTER_GAP_PX) * unitsPerPx
  const placement = layoutCluster(
    cluster.rows.map((row) => row.flatMap((id) => members.get(id)?.box ?? [])),
    {
      gap,
      rowGap: (cluster.rowGap ?? cluster.gap ?? CLUSTER_GAP_PX) * unitsPerPx,
      align: cluster.align ?? "center",
    },
  )
  const home = placement.at.get(cluster.anchor)
  if (!home) return out
  const rawX = origin[0] - (home[0] - anchorBox.offX)
  const rawY = origin[1] - (home[1] - anchorBox.offY)
  const [rx = 0, ry = 0, rw = 0, rh = 0] = frame.render
  const margin = (cluster.edgeMargin ?? CLUSTER_INSET_PX) * unitsPerPx
  const clamp = (v: number, lo: number, hi: number): number =>
    Math.min(Math.max(v, lo), Math.max(lo, hi))
  const groupX = clamp(rawX, rx + margin, rx + rw - margin - placement.width)
  const groupY = clamp(rawY, ry + margin, ry + rh - margin - placement.height)
  for (const [id, at] of placement.at) {
    const entry = members.get(id)
    if (entry) out.set(id, [at[0] - entry.offX + groupX, at[1] - entry.offY + groupY])
  }
  return out
}
