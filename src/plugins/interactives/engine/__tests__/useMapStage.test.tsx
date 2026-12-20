import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { MapStage } from "@/plugins/interactives/engine/stage"
import type { DrilldownAsset } from "@/plugins/interactives/engine/types"
import { useMapStage } from "@/plugins/interactives/engine/useMapStage"

const stageCtor = vi.hoisted(() => vi.fn())
vi.mock("@/plugins/interactives/engine/stage", () => ({
  MapStage: class {
    constructor(opts: unknown) {
      return stageCtor(opts)
    }
  },
}))

const overview = { paths: [], viewBox: "0 0 10 10" } as unknown as DrilldownAsset

function hosts(withLayer = true) {
  const viewport = document.createElement("div")
  if (withLayer) viewport.innerHTML = `<div data-drilldown-layer="overview"></div>`
  return {
    viewportRef: { current: viewport },
    layersRef: { current: document.createElement("div") },
  }
}

function deps(extra: Partial<Parameters<typeof useMapStage>[0]> = {}) {
  return {
    stageRef: { current: null as MapStage | null },
    ...hosts(),
    overview,
    onHover: vi.fn(),
    onSelect: vi.fn(),
    onCamera: vi.fn(),
    onReady: vi.fn(),
    ...extra,
  }
}

afterEach(() => vi.restoreAllMocks())

describe("useMapStage", () => {
  it("builds the stage, draws the overview and says when it's ready", () => {
    const stage = { renderBlocks: vi.fn(), destroy: vi.fn() }
    stageCtor.mockReturnValue(stage)
    const d = deps()
    const { result, unmount } = renderHook(() => useMapStage(d))
    expect(result.current).toBe(stage)
    expect(d.stageRef.current).toBe(stage)
    expect(stage.renderBlocks).toHaveBeenCalledWith([])
    expect(d.onReady).toHaveBeenCalledTimes(1)

    const { callbacks } = stageCtor.mock.calls[0]![0] as {
      callbacks: Record<string, (...args: unknown[]) => void>
    }
    callbacks.onHover!("west", { x: 1, y: 2 })
    callbacks.onSelect!("west", "keyboard")
    callbacks.onCamera!(2)
    expect(d.onHover).toHaveBeenCalledWith("west", { x: 1, y: 2 })
    expect(d.onSelect).toHaveBeenCalledWith("west", "keyboard")
    expect(d.onCamera).toHaveBeenCalledWith(2)

    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    callbacks.onAnchorMoved!("west", [1, 2], { layer: "overview", writable: true })
    callbacks.onAnchorMoved!("west", [1, 2], { layer: "west", writable: false })
    callbacks.onRegionMoved!("w1", [3, 4], { layer: "overview", writable: true })
    callbacks.onRegionMoved!("w1", [3, 4], { layer: "west", writable: false })
    callbacks.onLayoutReset!("west", { layer: "overview", writable: true })
    expect(info).toHaveBeenCalledTimes(5)
    expect(info.mock.calls[0]![0]).toContain("(anchors.json)")
    expect(info.mock.calls[3]![0]).toContain("no offsets file")

    unmount()
    expect(stage.destroy).toHaveBeenCalled()
    expect(d.stageRef.current).toBeNull()
  })

  it("stays empty without the server-rendered overview", () => {
    stageCtor.mockReset()
    const d = deps(hosts(false))
    const { result } = renderHook(() => useMapStage(d))
    expect(result.current).toBeNull()
    expect(stageCtor).not.toHaveBeenCalled()
    expect(d.onReady).not.toHaveBeenCalled()
  })

  it("logs and stays empty when the stage can't be built", () => {
    stageCtor.mockImplementation(() => {
      throw new Error("no layout")
    })
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const d = deps()
    const { result } = renderHook(() => useMapStage(d))
    expect(result.current).toBeNull()
    expect(error).toHaveBeenCalled()
    expect(d.onReady).not.toHaveBeenCalled()
  })
})
