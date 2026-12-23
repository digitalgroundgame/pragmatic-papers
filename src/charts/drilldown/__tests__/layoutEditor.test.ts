// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"

import { type EditorHost, type EditorLayer, LayoutEditor } from "../layoutEditor"

const SVGNS = "http://www.w3.org/2000/svg"

function layer(parentId: string | null): EditorLayer {
  const svg = document.createElementNS(SVGNS, "svg")
  const shapes = document.createElementNS(SVGNS, "g")
  shapes.innerHTML = `<path data-region-id="a" d="M0 0L10 0L10 10Z"/><path data-region-id="b" d="M0 0L10 0L10 10Z"/><path data-outline-for="a" d="M0 0"/>`
  const annotations = document.createElementNS(SVGNS, "g")
  annotations.innerHTML = `<g data-drilldown-block data-region-id="a"><rect data-block-hit/></g>`
  svg.append(shapes, annotations)
  svg.setPointerCapture = vi.fn()
  return { svg, shapes, annotations, flipY: true, parentId }
}

function host(
  layers: EditorLayer[],
  gutter = false,
): EditorHost<EditorLayer> & {
  callbacks: Required<EditorHost<EditorLayer>["callbacks"]>
} {
  return {
    layers: () => layers,
    anchorOf: () => [100, 200],
    inGutter: () => gutter,
    scaleOf: () => 2,
    clusters: () => undefined,
    refreshBlocks: vi.fn(),
    refreshMarks: vi.fn(),
    callbacks: { onAnchorMoved: vi.fn(), onRegionMoved: vi.fn(), onLayoutReset: vi.fn() },
  }
}

const pointer = (type: string, x: number, y: number, target?: Element): PointerEvent => {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true })
  Object.defineProperty(e, "pointerId", { value: 1 })
  if (target) Object.defineProperty(e, "target", { value: target })
  return e as PointerEvent
}

describe("LayoutEditor", () => {
  it("drags a block by px over the layer's scale, flipping Y, and reports it", () => {
    const l = layer(null)
    const h = host([l])
    const editor = new LayoutEditor(h)
    const block = l.annotations.querySelector("rect")!
    editor.press(l, pointer("pointerdown", 0, 0, block))
    l.svg.dispatchEvent(pointer("pointermove", 10, 10))
    expect(l.annotations.firstElementChild).toHaveAttribute("transform", "translate(5 5)")
    l.svg.dispatchEvent(pointer("pointerup", 10, 10))
    expect(l.annotations.firstElementChild).not.toHaveAttribute("transform")
    // 10px at 2px a unit is 5 units; down on screen is down in geographic Y.
    expect(editor.movedAnchor(l, "a")).toEqual([105, 195])
    expect(h.callbacks.onAnchorMoved).toHaveBeenCalledWith("a", [105, 195], {
      layer: "overview",
      writable: true,
    })
    expect(h.refreshBlocks).toHaveBeenCalled()
    expect(editor.anchorSignature(l)).toBe("a@105,195")
  })

  it("marks a gutter block's number as not from a file", () => {
    const l = layer("c")
    const h = host([l], true)
    new LayoutEditor(h).press(l, pointer("pointerdown", 0, 0, l.annotations.querySelector("rect")!))
    l.svg.dispatchEvent(pointer("pointerup", 2, 0))
    expect(h.callbacks.onAnchorMoved).toHaveBeenCalledWith("a", [101, 200], {
      layer: "c",
      writable: false,
    })
  })

  it("moves every region drawn at the same outline, outline clone included", () => {
    const l = layer(null)
    const h = host([l])
    const editor = new LayoutEditor(h)
    const [a, b] = l.shapes.querySelectorAll("path[data-region-id]")
    editor.press(l, pointer("pointerdown", 0, 0, a!))
    l.svg.dispatchEvent(pointer("pointerup", 4, 0))
    expect(a).toHaveAttribute("transform", "translate(2 0)")
    expect(b).toHaveAttribute("transform", "translate(2 0)")
    expect(l.shapes.querySelector("[data-outline-for]")).toHaveAttribute(
      "transform",
      "translate(2 0)",
    )
    expect(editor.nudgeOf(l, "b")).toEqual([2, 0])
    expect(h.callbacks.onRegionMoved).toHaveBeenCalledTimes(2)
    expect(h.refreshMarks).toHaveBeenCalled()
  })

  it("only lets the overview's nudges be written down", () => {
    const l = layer("c")
    const h = host([l])
    new LayoutEditor(h).press(l, pointer("pointerdown", 0, 0, l.shapes.querySelector("path")!))
    l.svg.dispatchEvent(pointer("pointerup", 4, 0))
    expect(h.callbacks.onRegionMoved).toHaveBeenCalledWith("a", [2, 0], {
      layer: "c",
      writable: false,
    })
  })

  it("ignores a press on nothing", () => {
    const l = layer(null)
    const h = host([l])
    const e = pointer("pointerdown", 0, 0, l.svg)
    new LayoutEditor(h).press(l, e)
    expect(e.defaultPrevented).toBe(false)
  })

  it("dumps each map's moves sorted and rounded, leaving out empty maps", () => {
    const overview = layer(null)
    const child = layer("c")
    const h = host([overview, child])
    const editor = new LayoutEditor(h)
    editor.press(child, pointer("pointerdown", 0, 0, child.shapes.querySelector("path")!))
    child.svg.dispatchEvent(pointer("pointerup", 3, 0))
    editor.press(
      overview,
      pointer("pointerdown", 0, 0, overview.annotations.querySelector("rect")!),
    )
    overview.svg.dispatchEvent(pointer("pointerup", 1, 0))
    expect(JSON.parse(editor.offsetsJSON())).toEqual({ c: { a: [2, 0], b: [2, 0] } })
    expect(JSON.parse(editor.anchorsJSON())).toEqual({ overview: { a: [101, 200] } })
  })

  it("dispose forgets everything and puts the shapes back", () => {
    const l = layer(null)
    const editor = new LayoutEditor(host([l]))
    const a = l.shapes.querySelector("path")!
    editor.press(l, pointer("pointerdown", 0, 0, a))
    l.svg.dispatchEvent(pointer("pointerup", 4, 0))
    editor.dispose()
    expect(a).not.toHaveAttribute("transform")
    expect(editor.offsetsJSON()).toBe("{}")
    expect(editor.anchorSignature(l)).toBe("")
  })
})
