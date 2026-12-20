import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Place } from "@/plugins/interactives/engine/navigation"
import type { RegionIndex, RegionInfo } from "@/plugins/interactives/engine/types"
import { useMapAddress } from "@/plugins/interactives/engine/useMapAddress"

const regions: RegionIndex = {
  byId: { west: { id: "west", label: "West", parentId: null } as RegionInfo },
  topLevel: ["west"],
  childrenOf: {},
}

function target() {
  return {
    regions,
    shownParent: () => null,
    revealRegion: vi.fn(async () => true),
    drillIn: vi.fn(async () => undefined),
    drillOut: vi.fn(async () => undefined),
    deselect: vi.fn(),
    showPane: vi.fn(),
    pin: vi.fn(),
    moving: { current: false },
  }
}

const nowhere: Place = { selected: null, parentId: null, paneOpen: false, pinned: null }

beforeEach(() => window.history.replaceState(null, "", "/map"))
afterEach(() => vi.restoreAllMocks())

describe("useMapAddress", () => {
  it("writes nothing until the address has been read", () => {
    const t = target()
    const { rerender } = renderHook((place: Place) => useMapAddress(place, 0, t), {
      initialProps: nowhere,
    })
    rerender({ ...nowhere, selected: "west" })
    expect(window.location.search).toBe("")
  })

  it("reads the address on restore, then pushes the reader's moves", async () => {
    window.history.replaceState(null, "", "/map?region=west")
    const t = target()
    const push = vi.spyOn(window.history, "pushState")
    const { result, rerender } = renderHook((place: Place) => useMapAddress(place, 0, t), {
      initialProps: { ...nowhere, selected: "west" } as Place,
    })
    await act(() => result.current.restore())
    expect(t.revealRegion).toHaveBeenCalledWith("west")
    rerender({ ...nowhere, selected: "west", paneOpen: true })
    expect(window.location.search).toBe("?region=west&pane=1")
    expect(push).not.toHaveBeenCalled()
    rerender(nowhere)
    expect(window.location.search).toBe("")
    expect(push).toHaveBeenCalledTimes(1)
  })

  it("holds the address while a move is in flight, and writes when it settles", async () => {
    const t = target()
    const { result, rerender } = renderHook(
      ({ place, settled }: { place: Place; settled: number }) => useMapAddress(place, settled, t),
      { initialProps: { place: nowhere, settled: 0 } },
    )
    await act(() => result.current.restore())
    t.moving.current = true
    rerender({ place: { ...nowhere, parentId: "west" }, settled: 0 })
    expect(window.location.search).toBe("")
    t.moving.current = false
    rerender({ place: { ...nowhere, parentId: "west" }, settled: 1 })
    expect(window.location.search).toBe("?view=west")
  })

  it("follows the reader back through history", async () => {
    const t = target()
    const { unmount } = renderHook(() => useMapAddress(nowhere, 0, t))
    window.history.replaceState(null, "", "/map?view=west")
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"))
    })
    expect(t.drillIn).toHaveBeenCalledWith("west")
    unmount()
    window.dispatchEvent(new PopStateEvent("popstate"))
    expect(t.drillIn).toHaveBeenCalledTimes(1)
  })
})
