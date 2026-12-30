"use client"

import { useEffect, useEffectEvent, useState } from "react"

import { DEFAULT_VIEWBOX } from "./geometry"
import { buildRegionIndex } from "./regions"
import { MapStage, type StageCallbacks, type StageOptions } from "./stage"
import type { DrilldownAsset } from "./types"

export interface MapStageDeps {
  /** Set to the stage while it is mounted, for handlers that act on it. */
  stageRef: React.RefObject<MapStage | null>
  viewportRef: React.RefObject<HTMLElement | null>
  layersRef: React.RefObject<HTMLElement | null>
  overview: DrilldownAsset
  onHover: StageCallbacks["onHover"]
  onSelect: StageCallbacks["onSelect"]
  onCamera: (zoom: number) => void
  /** The stage is up and showing the overview's blocks, so a drill can run. */
  onReady: () => void
}

/**
 * The map's stage, or null when it can't be built. A plain function because the React
 * Compiler can't compile a `try` around `??` and `?.`, and would leave the hook unmemoized.
 */
function mountStage(options: StageOptions): MapStage | null {
  try {
    return new MapStage(options)
  } catch (err) {
    console.error("[interactive-map] drilldown stage failed to mount:", err)
    return null
  }
}

/**
 * Build the stage over the server-rendered overview, once per overview asset. The callbacks
 * are read when they fire, so the stage always reaches the current ones. Returns the stage as
 * a value, for the hooks that have to re-run when it appears.
 */
export function useMapStage({
  stageRef,
  viewportRef,
  layersRef,
  overview,
  onHover,
  onSelect,
  onCamera,
  onReady,
}: MapStageDeps): MapStage | null {
  const [mounted, setMounted] = useState<MapStage | null>(null)
  const hover = useEffectEvent<StageCallbacks["onHover"]>((id, point) => onHover(id, point))
  const choose = useEffectEvent<StageCallbacks["onSelect"]>((id, via) => onSelect(id, via))
  const camera = useEffectEvent((zoom: number) => onCamera(zoom))
  const ready = useEffectEvent(() => onReady())

  useEffect(() => {
    const viewport = viewportRef.current
    const layersHost = layersRef.current
    const overviewLayer = viewport?.querySelector<HTMLElement>('[data-drilldown-layer="overview"]')
    if (!viewport || !layersHost || !overviewLayer) return
    const stage = mountStage({
      viewport,
      overviewLayer,
      layersHost,
      overviewViewBox: overview.viewBox ?? DEFAULT_VIEWBOX,
      flipY: overview.flipY,
      overviewStep: overview.step,
      regions: buildRegionIndex([overview]),
      seats: overview.payload?.seats ?? null,
      callbacks: {
        onHover: (id, point) => hover(id, point),
        onSelect: (id, via) => choose(id, via),
        onCamera: (zoom) => camera(zoom),
        // The map a drag happened on decides what its number is worth: the Ninth's block
        // has one place on the national map and another in the gutter of its own.
        onAnchorMoved: (id, at, where) =>
          // eslint-disable-next-line no-console -- the layout editor's whole output
          console.info(
            `[interactive-map] anchor "${id}": [${at[0]}, ${at[1]}] — on ${where.layer}` +
              (where.writable ? " (anchors.json)" : " (gutter, computed — not from a file)"),
          ),
        onLayoutReset: (id, where) =>
          // eslint-disable-next-line no-console -- the layout editor's whole output
          console.info(`[interactive-map] reset "${id}" — on ${where.layer}`),
        onRegionMoved: (id, by, where) =>
          // eslint-disable-next-line no-console -- the layout editor's whole output
          console.info(
            `[interactive-map] offset "${id}": [${by[0]}, ${by[1]}] — on ${where.layer}` +
              (where.writable ? " (offsets.json)" : " (this map has no offsets file)"),
          ),
      },
    })
    if (!stage) return
    stageRef.current = stage
    setMounted(stage)
    stage.renderBlocks(buildRegionIndex([overview]).topLevel)
    ready()
    return () => {
      stage.destroy()
      if (stageRef.current === stage) stageRef.current = null
      setMounted(null)
    }
  }, [overview, stageRef, viewportRef, layersRef])

  return mounted
}
