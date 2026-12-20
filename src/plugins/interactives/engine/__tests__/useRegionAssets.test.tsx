import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { AssetLoader } from "@/plugins/interactives/engine/assetLoader"
import type { DrilldownAsset } from "@/plugins/interactives/engine/types"
import { useRegionAssets } from "@/plugins/interactives/engine/useRegionAssets"

const childAssets = [{ regionId: "west", url: "/west.json", geometryUrl: "/west.svg" }]
const asset = { paths: [] } as unknown as DrilldownAsset

function fakeLoader(load: AssetLoader["load"], cached?: DrilldownAsset): AssetLoader {
  return { get: () => cached, load } as unknown as AssetLoader
}

afterEach(() => vi.restoreAllMocks())

describe("useRegionAssets", () => {
  it("has nothing to fetch for a region without a map", async () => {
    const load = vi.fn()
    const { result } = renderHook(() => useRegionAssets(fakeLoader(load), childAssets))
    await expect(result.current.ensureAsset("east")).resolves.toBeNull()
    expect(load).not.toHaveBeenCalled()
  })

  it("hands back a map the loader already holds without fetching", async () => {
    const load = vi.fn()
    const { result } = renderHook(() => useRegionAssets(fakeLoader(load, asset), childAssets))
    await expect(result.current.ensureAsset("west")).resolves.toBe(asset)
    expect(load).not.toHaveBeenCalled()
    expect(result.current.loadState).toEqual({})
  })

  it("marks a map loading, then keeps it once it arrives", async () => {
    let resolve!: (a: DrilldownAsset) => void
    const load = vi.fn(() => new Promise<DrilldownAsset>((r) => (resolve = r)))
    const { result } = renderHook(() => useRegionAssets(fakeLoader(load), childAssets))
    let pending!: Promise<DrilldownAsset | null>
    act(() => {
      pending = result.current.ensureAsset("west")
    })
    expect(load).toHaveBeenCalledWith("/west.json", "/west.svg")
    expect(result.current.loadState).toEqual({ west: "loading" })
    await act(async () => {
      resolve(asset)
      await pending
    })
    expect(result.current.loaded).toEqual({ west: asset })
    expect(result.current.loadState).toEqual({})
  })

  it("records a failed fetch for the pane to show", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const load = vi.fn(async () => {
      throw new Error("offline")
    })
    const { result } = renderHook(() => useRegionAssets(fakeLoader(load), childAssets))
    let got: DrilldownAsset | null = asset
    await act(async () => {
      got = await result.current.ensureAsset("west")
    })
    expect(got).toBeNull()
    expect(result.current.loadState).toEqual({ west: "error" })
    expect(result.current.loaded).toEqual({})
  })
})
