import { act, fireEvent, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { DrilldownPaneHandle } from "@/plugins/interactives/engine/DrilldownPane"
import type { RegionIndex, RegionInfo } from "@/plugins/interactives/engine/types"
import { useRailPane } from "@/plugins/interactives/engine/useRailPane"
import { useSelection } from "@/plugins/interactives/engine/useSelection"

const region = (id: string, parentId: string | null = null): RegionInfo =>
  ({ id, label: id, parentId }) as RegionInfo
const regions: RegionIndex = {
  byId: { west: region("west"), w1: region("w1", "west"), east: region("east") },
  topLevel: ["west", "east"],
  childrenOf: { west: ["w1"] },
}
const childAssets = [{ regionId: "west", url: "/west.json", geometryUrl: "/west.svg" }]

function setup() {
  const ensureAsset = vi.fn(async () => null)
  const root = document.createElement("div")
  root.innerHTML = `<div data-drilldown-selector><button data-region-item="west">West</button></div>`
  document.body.append(root)
  const focusHeading = vi.fn()
  const rootRef = { current: root }
  const paneRef = { current: { focusHeading } as unknown as DrilldownPaneHandle }
  const hook = renderHook(() => {
    const rail = useRailPane(false)
    const selection = useSelection({ regions, childAssets, ensureAsset, rail, rootRef, paneRef })
    return { rail, selection }
  })
  return { ...hook, ensureAsset, root, focusHeading }
}

describe("useSelection", () => {
  it("selects a region, opens its pane and fetches the map it lives on", () => {
    const { result, ensureAsset, focusHeading } = setup()
    act(() => result.current.selection.select("w1"))
    expect(result.current.selection.selected).toBe("w1")
    expect(result.current.rail.paneOpen).toBe(true)
    expect(ensureAsset).toHaveBeenCalledWith("west")
    expect(focusHeading).not.toHaveBeenCalled()
  })

  it("ignores an unknown region", () => {
    const { result } = setup()
    act(() => result.current.selection.select("nowhere"))
    expect(result.current.selection.selected).toBeNull()
  })

  it("toggles the pane on a second choice of the same region, unless forced", () => {
    const { result } = setup()
    act(() => result.current.selection.select("east"))
    act(() => result.current.selection.select("east"))
    expect(result.current.rail.paneOpen).toBe(false)
    act(() => result.current.selection.select("east"))
    act(() => result.current.selection.select("east", "pointer", { force: true }))
    expect(result.current.rail.paneOpen).toBe(true)
    expect(result.current.rail.railChoice).toBe(false)
  })

  it("moves focus into the pane after a keyboard selection", () => {
    const { result, focusHeading } = setup()
    act(() => result.current.selection.select("east", "keyboard"))
    expect(focusHeading).toHaveBeenCalled()
  })

  it("drops a pin made for another region when selecting elsewhere", () => {
    const { result } = setup()
    act(() => result.current.selection.select("west"))
    act(() => result.current.selection.requestPin("west", "a"))
    expect(result.current.selection.pinRequest).toEqual({
      regionId: "west",
      recordId: "a",
      nonce: 1,
    })
    act(() => result.current.selection.requestPin("west", "a"))
    expect(result.current.selection.pinRequest?.nonce).toBe(2)
    act(() => result.current.selection.select("east"))
    expect(result.current.selection.pinRequest).toBeNull()
  })

  it("arrives on a region without opening the pane", () => {
    const { result, focusHeading } = setup()
    act(() => result.current.selection.arrive("west", "keyboard"))
    expect(result.current.selection.selected).toBe("west")
    expect(result.current.rail.paneOpen).toBe(false)
    act(() => result.current.rail.showPane(true))
    expect(focusHeading).toHaveBeenCalled()
  })

  it("closes on Escape and hands focus back to the selector", () => {
    const { result, root } = setup()
    act(() => result.current.selection.select("west"))
    act(() => result.current.selection.setPinned("a"))
    const item = root.querySelector("button")
    root.tabIndex = -1
    root.focus()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(result.current.selection.selected).toBeNull()
    expect(result.current.selection.pinned).toBeNull()
    expect(result.current.rail.paneOpen).toBe(false)
    expect(document.activeElement).toBe(item)
  })
})
