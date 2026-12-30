"use client"

import { useState } from "react"

import type { AssetLoader } from "./assetLoader"
import type { ChildAssetRef, DrilldownAsset } from "./types"

export type LoadState = "loading" | "error"

export interface RegionAssets {
  /** The child maps fetched so far, by the region that owns each. */
  loaded: Record<string, DrilldownAsset>
  /** Child maps on their way, or that failed; absent once one has arrived. */
  loadState: Record<string, LoadState>
  /** Fetch a region's own map, or hand back the copy already here. Null when it has none or
   *  the fetch fails; the failure is kept in `loadState` for the pane to show. */
  ensureAsset(key: string): Promise<DrilldownAsset | null>
}

/** A copy of `record` without `key`. */
function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const rest = { ...record }
  delete rest[key]
  return rest
}

/** The drilldown's child maps, fetched on demand through `loader`. */
export function useRegionAssets(loader: AssetLoader, childAssets: ChildAssetRef[]): RegionAssets {
  const [loaded, setLoaded] = useState<Record<string, DrilldownAsset>>({})
  const [loadState, setLoadState] = useState<Record<string, LoadState>>({})

  const ensureAsset = async (key: string): Promise<DrilldownAsset | null> => {
    const ref = childAssets.find((a) => a.regionId === key)
    if (!ref) return null
    const cached = loader.get(ref.url)
    if (cached) return cached
    setLoadState((s) => ({ ...s, [key]: "loading" }))
    try {
      const asset = await loader.load(ref.url, ref.geometryUrl)
      setLoaded((prev) => (prev[key] === asset ? prev : { ...prev, [key]: asset }))
      setLoadState((s) => withoutKey(s, key))
      return asset
    } catch (err) {
      console.error(`[interactive-map] failed to load region asset for "${key}":`, err)
      setLoadState((s) => ({ ...s, [key]: "error" }))
      return null
    }
  }

  return { loaded, loadState, ensureAsset }
}
