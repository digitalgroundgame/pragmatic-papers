import { describe, expect, it, vi } from "vitest"

import {
  addressFor,
  type AddressContext,
  applyAddress,
  type OpenContext,
  openRegion,
  placeOf,
} from "@/plugins/interactives/engine/navigation"
import type { RegionIndex, RegionInfo } from "@/plugins/interactives/engine/types"

const region = (id: string, parentId: string | null = null): RegionInfo =>
  ({ id, label: id, parentId }) as RegionInfo

// west has a map of its own; w1 lives on it; scotus is top-level with no map.
const regions: RegionIndex = {
  byId: {
    west: region("west"),
    east: region("east"),
    w1: region("w1", "west"),
    scotus: region("scotus"),
  },
  topLevel: ["west", "east", "scotus"],
  childrenOf: { west: ["w1"] },
}
const childAssets = [{ regionId: "west", url: "/west.json", geometryUrl: "/west.svg" }]
const loc = (search: string) => ({ pathname: "/interactives/courts", search, hash: "#map" })

describe("placeOf", () => {
  it("names the region, or else the map, never both", () => {
    expect(placeOf(new URLSearchParams("region=w1&view=west"))).toBe("w1|")
    expect(placeOf(new URLSearchParams("view=west&pane=1"))).toBe("|west")
    expect(placeOf(new URLSearchParams(""))).toBe("|")
  })
})

describe("addressFor", () => {
  const place = { selected: null, parentId: null, paneOpen: false, pinned: null }

  it("writes nothing when the address already says so", () => {
    expect(addressFor(loc("?view=west"), { ...place, parentId: "west" }, "|west")).toEqual({
      place: "|west",
      write: null,
    })
  })

  it("pushes a move to a new place, keeping the path, other keys and hash", () => {
    const { place: next, write } = addressFor(
      loc("?x=1"),
      { ...place, selected: "w1", parentId: "west", paneOpen: true, pinned: "a" },
      "|west",
    )
    expect(next).toBe("w1|")
    expect(write).toEqual({
      url: "/interactives/courts?x=1&region=w1&pane=1&record=a#map",
      step: true,
    })
  })

  it("replaces when only the pane or the pin changed", () => {
    const { write } = addressFor(
      loc("?region=w1"),
      { ...place, selected: "w1", paneOpen: true },
      "w1|",
    )
    expect(write).toEqual({ url: "/interactives/courts?region=w1&pane=1#map", step: false })
  })

  it("replaces the first write after nothing was placed, and drops a pin with the pane shut", () => {
    const { write } = addressFor(
      loc("?region=w1&record=a"),
      { ...place, selected: "w1", pinned: "a" },
      null,
    )
    expect(write).toEqual({ url: "/interactives/courts?region=w1#map", step: false })
  })

  it("clears every key on the bare overview", () => {
    const { write } = addressFor(loc("?view=west&pane=1"), place, "|west")
    expect(write).toEqual({ url: "/interactives/courts#map", step: true })
  })
})

function openContext(shown: string | null = null): OpenContext & {
  shown: { current: string | null }
} {
  const shown$ = { current: shown }
  return {
    shown: shown$,
    regions,
    childAssets,
    drillable: new Set(["west"]),
    shownParent: () => shown$.current,
    drillIn: vi.fn(async (id: string) => {
      shown$.current = id
    }),
    drillOut: vi.fn(async () => {
      shown$.current = null
    }),
    select: vi.fn(),
    moving: { current: false },
    settle: vi.fn(),
  }
}

describe("openRegion", () => {
  it("opens a region with a map of its own in one move, selecting nothing more", async () => {
    const ctx = openContext()
    await openRegion(ctx, "west", "keyboard")
    expect(ctx.drillIn).toHaveBeenCalledWith("west", "keyboard")
    expect(ctx.select).not.toHaveBeenCalled()
    expect(ctx.settle).toHaveBeenCalledTimes(1)
    expect(ctx.moving.current).toBe(false)
  })

  it("moves to the map a region sits on, then selects it", async () => {
    const ctx = openContext()
    await openRegion(ctx, "w1", "pointer", { force: true })
    expect(ctx.drillIn).toHaveBeenCalledWith("west")
    expect(ctx.select).toHaveBeenCalledWith("w1", "pointer", { force: true })
  })

  it("leaves a child map for a region with no map at all", async () => {
    const ctx = openContext("west")
    await openRegion(ctx, "scotus", "pointer")
    expect(ctx.drillOut).toHaveBeenCalled()
    expect(ctx.select).toHaveBeenCalledWith("scotus", "pointer", undefined)
  })

  it("selects what is already on screen without moving", async () => {
    const ctx = openContext("west")
    await openRegion(ctx, "w1", "pointer")
    expect(ctx.drillIn).not.toHaveBeenCalled()
    expect(ctx.drillOut).not.toHaveBeenCalled()
    expect(ctx.select).toHaveBeenCalled()
  })

  it("ignores an unknown region", async () => {
    const ctx = openContext()
    await openRegion(ctx, "nowhere", "pointer")
    expect(ctx.select).not.toHaveBeenCalled()
    expect(ctx.settle).not.toHaveBeenCalled()
  })

  it("leaves settling to the outer move when nested in one", async () => {
    const ctx = openContext()
    ctx.moving.current = true
    await openRegion(ctx, "w1", "pointer")
    expect(ctx.moving.current).toBe(true)
    expect(ctx.settle).not.toHaveBeenCalled()
  })

  it("settles even when the move throws", async () => {
    const ctx = openContext()
    ctx.drillIn = vi.fn(async () => {
      throw new Error("boom")
    })
    await expect(openRegion(ctx, "west", "pointer")).rejects.toThrow("boom")
    expect(ctx.moving.current).toBe(false)
    expect(ctx.settle).toHaveBeenCalledTimes(1)
  })
})

function addressContext(shown: string | null = null): AddressContext {
  const shown$ = { current: shown }
  return {
    regions,
    shownParent: () => shown$.current,
    revealRegion: vi.fn(async () => true),
    drillIn: vi.fn(async (id: string) => {
      shown$.current = id
    }),
    drillOut: vi.fn(async () => {
      shown$.current = null
    }),
    deselect: vi.fn(),
    showPane: vi.fn(),
    pin: vi.fn(),
    moving: { current: false },
    placed: { current: null },
  }
}

describe("applyAddress", () => {
  it("reveals a region and pins its record, which opens the pane", async () => {
    const ctx = addressContext()
    await applyAddress(ctx, "?region=w1&record=a")
    expect(ctx.revealRegion).toHaveBeenCalledWith("w1")
    expect(ctx.showPane).toHaveBeenCalledWith(true)
    expect(ctx.pin).toHaveBeenCalledWith("w1", "a")
    expect(ctx.placed.current).toBe("w1|")
    expect(ctx.moving.current).toBe(false)
  })

  it("keeps the pane shut on a region the address doesn't open it for", async () => {
    const ctx = addressContext()
    await applyAddress(ctx, "?region=w1")
    expect(ctx.showPane).toHaveBeenCalledWith(false)
    expect(ctx.pin).not.toHaveBeenCalled()
  })

  it("stands on the named map with nothing selected", async () => {
    const ctx = addressContext()
    await applyAddress(ctx, "?view=west&pane=1")
    expect(ctx.deselect).toHaveBeenCalled()
    expect(ctx.drillIn).toHaveBeenCalledWith("west")
    expect(ctx.showPane).toHaveBeenCalledWith(true)
    expect(ctx.placed.current).toBe("|west")
  })

  it("comes back to the overview on a bare address, leaving the pane alone", async () => {
    const ctx = addressContext("west")
    await applyAddress(ctx, "")
    expect(ctx.drillOut).toHaveBeenCalled()
    expect(ctx.showPane).not.toHaveBeenCalled()
  })

  it("treats an unknown region as no region", async () => {
    const ctx = addressContext()
    await applyAddress(ctx, "?region=nowhere")
    expect(ctx.revealRegion).not.toHaveBeenCalled()
    expect(ctx.deselect).toHaveBeenCalled()
  })
})
