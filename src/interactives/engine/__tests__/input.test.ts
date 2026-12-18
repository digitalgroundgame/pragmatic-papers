// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type InputHost, PAN_SLOP, wireInput } from "../input"

const SVGNS = "http://www.w3.org/2000/svg"

function fakeHost(
  over: Partial<InputHost> = {},
): InputHost & { [K in keyof InputHost]: ReturnType<typeof vi.fn> } {
  return {
    regionOf: vi.fn((path: SVGPathElement) => path.getAttribute("data-region-id")),
    hovered: vi.fn(() => null),
    requestHover: vi.fn(),
    showHover: vi.fn(),
    movePointer: vi.fn(),
    endHover: vi.fn(),
    select: vi.fn(),
    editing: vi.fn(() => false),
    editPress: vi.fn(),
    zoom: vi.fn(() => 1),
    zoomMax: vi.fn(() => 6),
    zoomBy: vi.fn(),
    viewportHeight: vi.fn(() => 800),
    beginPan: vi.fn(() => null),
    endPan: vi.fn(),
    ...over,
  } as never
}

function pointer(type: string, init: { x?: number; y?: number; button?: number } = {}): Event {
  const e = new MouseEvent(type, {
    bubbles: true,
    clientX: init.x ?? 0,
    clientY: init.y ?? 0,
    button: init.button ?? 0,
  })
  return e
}

describe("wireInput", () => {
  let svg: SVGSVGElement
  let path: SVGPathElement
  let block: SVGGElement
  let stop: () => void

  beforeEach(() => {
    svg = document.createElementNS(SVGNS, "svg")
    path = document.createElementNS(SVGNS, "path")
    path.setAttribute("data-region-id", "west")
    block = document.createElementNS(SVGNS, "g")
    block.setAttribute("data-drilldown-block", "")
    block.setAttribute("data-region-id", "east")
    block.appendChild(document.createElementNS(SVGNS, "rect"))
    svg.append(path, block)
    document.body.append(svg)
  })
  afterEach(() => {
    stop?.()
    svg.remove()
  })

  it("asks for a hover on the region or block under the pointer", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    path.dispatchEvent(pointer("pointerover", { x: 3, y: 4 }))
    block.firstChild!.dispatchEvent(pointer("pointerover", { x: 5, y: 6 }))
    expect(host.requestHover.mock.calls).toEqual([
      ["west", { x: 3, y: 4 }],
      ["east", { x: 5, y: 6 }],
    ])
  })

  it("only asks to clear a hover when something is lit", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    svg.dispatchEvent(pointer("pointerover"))
    expect(host.requestHover).not.toHaveBeenCalled()
    host.hovered.mockReturnValue("west")
    svg.dispatchEvent(pointer("pointerover"))
    expect(host.requestHover).toHaveBeenCalledWith(null, null)
  })

  it("ends the hover when the pointer leaves or focus goes", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    svg.dispatchEvent(new Event("pointerleave"))
    svg.dispatchEvent(new FocusEvent("focusout"))
    expect(host.endHover).toHaveBeenCalledTimes(2)
  })

  it("chooses a region by click, telling a keyboard click from a pointer's", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    path.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
    path.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }))
    expect(host.select.mock.calls).toEqual([
      ["west", "pointer"],
      ["west", "keyboard"],
    ])
  })

  it("chooses a region with Enter or Space, and ignores other keys", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    for (const key of ["Enter", " ", "a"]) {
      path.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }))
    }
    expect(host.select).toHaveBeenCalledTimes(2)
  })

  it("lights a focused region at its middle", () => {
    const host = fakeHost()
    stop = wireInput(svg, host)
    path.getBoundingClientRect = () => ({ left: 10, top: 20, width: 40, height: 60 }) as DOMRect
    path.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    expect(host.showHover).toHaveBeenCalledWith("west", { x: 30, y: 50 })
  })

  it("hands every press to the editor while editing", () => {
    const host = fakeHost({ editing: vi.fn(() => true) as never })
    stop = wireInput(svg, host)
    path.dispatchEvent(pointer("pointerdown"))
    expect(host.editPress).toHaveBeenCalledTimes(1)
  })

  describe("wheel", () => {
    const wheel = (deltaY: number, extra: WheelEventInit = {}): WheelEvent =>
      new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY, ...extra })

    it("zooms about the pointer", () => {
      const host = fakeHost()
      stop = wireInput(svg, host)
      const e = wheel(-100, { clientX: 7, clientY: 8 })
      svg.dispatchEvent(e)
      expect(e.defaultPrevented).toBe(true)
      expect(host.zoomBy).toHaveBeenCalledWith(expect.any(Number), { x: 7, y: 8 })
      expect(host.zoomBy.mock.calls[0]![0]).toBeGreaterThan(1)
    })

    it("hands a scroll that can't change anything back to the page", () => {
      const host = fakeHost()
      stop = wireInput(svg, host)
      const out = wheel(100)
      svg.dispatchEvent(out)
      host.zoom.mockReturnValue(6)
      const inward = wheel(-100)
      svg.dispatchEvent(inward)
      expect(out.defaultPrevented).toBe(false)
      expect(inward.defaultPrevented).toBe(false)
      expect(host.zoomBy).not.toHaveBeenCalled()
    })

    it("always takes a pinch", () => {
      const host = fakeHost()
      stop = wireInput(svg, host)
      svg.dispatchEvent(wheel(100, { ctrlKey: true }))
      expect(host.zoomBy).toHaveBeenCalledTimes(1)
    })
  })

  describe("drag to pan", () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it("pans once the pointer passes the slop, and drops the click that follows", () => {
      const panTo = vi.fn()
      const host = fakeHost({
        zoom: vi.fn(() => 2) as never,
        beginPan: vi.fn(() => panTo) as never,
      })
      stop = wireInput(svg, host)
      path.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }))
      window.dispatchEvent(pointer("pointermove", { x: PAN_SLOP - 1, y: 0 }))
      expect(host.beginPan).not.toHaveBeenCalled()
      window.dispatchEvent(pointer("pointermove", { x: 10, y: 5 }))
      window.dispatchEvent(pointer("pointerup"))
      expect(panTo).toHaveBeenCalledWith(10, 5)
      expect(host.endPan).toHaveBeenCalledTimes(1)
      path.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
      expect(host.select).not.toHaveBeenCalled()
      vi.advanceTimersByTime(0)
      path.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
      expect(host.select).toHaveBeenCalledTimes(1)
    })

    it("leaves a short press as a click", () => {
      const host = fakeHost({ zoom: vi.fn(() => 2) as never })
      stop = wireInput(svg, host)
      path.dispatchEvent(pointer("pointerdown"))
      window.dispatchEvent(pointer("pointerup"))
      path.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }))
      expect(host.endPan).not.toHaveBeenCalled()
      expect(host.select).toHaveBeenCalledWith("west", "pointer")
    })

    it("doesn't pan the whole map", () => {
      const host = fakeHost()
      stop = wireInput(svg, host)
      path.dispatchEvent(pointer("pointerdown"))
      window.dispatchEvent(pointer("pointermove", { x: 50, y: 0 }))
      expect(host.beginPan).not.toHaveBeenCalled()
    })
  })

  it("stops listening when told to", () => {
    const host = fakeHost()
    wireInput(svg, host)()
    path.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    expect(host.select).not.toHaveBeenCalled()
  })
})
