// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MORPH_MS } from "../morph"
import {
  buildMorphPlan,
  cameraFor,
  destOf,
  type MorphLayer,
  morphSources,
  setFades,
  sizeBlocks,
  type TransitionHost,
  Transitions,
  zoomedDestOf,
} from "../transitions"
import type { ViewBox } from "../types"

const SVGNS = "http://www.w3.org/2000/svg"

interface PathSpec {
  d: string
  role: string
  region?: string
  outlineFor?: string
  inset?: boolean
}

/** A layer with these paths and, optionally, one seat block. */
function layer(
  paths: PathSpec[],
  {
    viewBox = [0, 0, 100, 100] as ViewBox,
    flipY = true,
    step = 1,
    parentId = null as string | null,
    block = false,
  } = {},
): MorphLayer {
  const shapes = document.createElementNS(SVGNS, "g")
  for (const p of paths) {
    const el = document.createElementNS(SVGNS, "path")
    el.setAttribute("d", p.d)
    el.setAttribute("data-role", p.role)
    if (p.region) el.setAttribute("data-region-id", p.region)
    if (p.outlineFor) el.setAttribute("data-outline-for", p.outlineFor)
    if (p.inset) el.setAttribute("data-inset", "true")
    el.setAttribute("id", `p-${p.region ?? p.role}`)
    el.setAttribute("tabindex", "0")
    el.setAttribute("data-selected", "")
    shapes.appendChild(el)
  }
  const annotations = document.createElementNS(SVGNS, "g")
  if (block) {
    const group = document.createElementNS(SVGNS, "g")
    group.setAttribute("data-drilldown-blocks", "")
    group.innerHTML = `<g data-drilldown-block data-region-id="b"><rect data-block-hit x="10" y="10" width="4" height="2"/></g>`
    annotations.appendChild(group)
  }
  return { shapes, annotations, viewBox, render: viewBox, flipY, step, parentId }
}

const square = (x: number, y: number, s: number): string =>
  `M${x} ${y}L${x + s} ${y}L${x + s} ${y + s}L${x} ${y + s}Z`

// The overview draws circuit "c" small; the child draws the same outline large, plus a district.
const overview = (): MorphLayer =>
  layer(
    [
      { d: square(10, 10, 10), role: "parent", region: "c" },
      { d: square(60, 60, 10), role: "parent", region: "other" },
      { d: square(0, 0, 2), role: "decorative" },
    ],
    { block: true },
  )
const child = (opts: Parameters<typeof layer>[1] = {}): MorphLayer =>
  layer(
    [
      { d: square(0, 0, 100), role: "parent", region: "c" },
      { d: square(10, 10, 20), role: "child", region: "d" },
    ],
    { parentId: "c", block: true, ...opts },
  )

describe("morphSources", () => {
  it("keys shapes, outlines and decoration the way both files share them", () => {
    const l = layer([
      { d: square(0, 0, 1), role: "parent", region: "a", inset: true },
      { d: square(0, 0, 1), role: "outline", outlineFor: "a", inset: true },
      { d: square(0, 0, 1), role: "decorative" },
      { d: square(0, 0, 1), role: "decorative" },
    ])
    expect(morphSources(l).map(({ key, inset }) => [key, inset])).toEqual([
      ["shape:a", true],
      ["outline:a", false],
      ["deco:overview:0", false],
      ["deco:overview:1", false],
    ])
  })
})

describe("buildMorphPlan", () => {
  it("pairs the shared shape and fades the rest", () => {
    const plan = buildMorphPlan(overview(), child(), 3)!
    expect(plan.pairs.map((p) => p.key)).toEqual(["shape:c"])
    expect(plan.blocksGen).toBe(3)
    expect(plan.el).toHaveAttribute("data-drilldown-layer", "morph")
    expect(plan.svg).toHaveAttribute("aria-hidden", "true")
    // The other circuit and the decoration fade out; the district fades in.
    expect(plan.fadeOut[0]!.querySelectorAll("path")).toHaveLength(2)
    expect(plan.fadeIn[0]!.querySelectorAll("path")).toHaveLength(1)
    // Seat blocks are cloned into both fade groups.
    expect(plan.blocksOut.querySelectorAll("g[data-drilldown-block]")).toHaveLength(1)
    expect(plan.blocksIn.querySelectorAll("g[data-drilldown-block]")).toHaveLength(1)
  })

  it("strips what makes the original focusable or lit from its clones", () => {
    const node = buildMorphPlan(overview(), child(), 0)!.pairs[0]!.node
    for (const a of ["id", "tabindex", "data-selected"]) expect(node).not.toHaveAttribute(a)
    expect(node).toHaveAttribute("data-region-id", "c")
  })

  it("declines when the files flip Y differently", () => {
    expect(buildMorphPlan(overview(), child({ flipY: false }), 0)).toBeNull()
  })

  it("declines when nothing would travel", () => {
    const unrelated = layer([{ d: square(0, 0, 5), role: "child", region: "z" }], {
      parentId: "c",
    })
    expect(buildMorphPlan(overview(), unrelated, 0)).toBeNull()
  })

  it("puts the child's ends back on the overview's grid", () => {
    const fine = buildMorphPlan(overview(), child({ step: 2 }), 0)!
    const plain = buildMorphPlan(overview(), child(), 0)!
    expect(fine.contentTo[2]).toBeCloseTo(plain.contentTo[2]! * 2)
    // The child's own units are measured before the rescale.
    expect(fine.localContent).toEqual(plain.localContent)
  })
})

describe("camera helpers", () => {
  const plan = () => buildMorphPlan(overview(), child(), 0)!

  it("starts on the whole overview and lands on the child's own box", () => {
    const p = plan()
    const start = cameraFor(p, 0)
    p.vbStart.forEach((v, i) => expect(start[i]).toBeCloseTo(v))
    // By the end the drawing is in the child's frame, so the camera is on its box.
    const end = cameraFor(p, 1)
    p.layer.render.forEach((v, i) => expect(end[i]).toBeCloseTo(v))
  })

  it("aims a zoomed reader's flight at what they were looking at", () => {
    const p = plan()
    expect(zoomedDestOf(p, null)).toBeUndefined()
    const half = zoomedDestOf(p, [0, 0, 50, 50])!
    expect(half[2]).toBeCloseTo(destOf(p)[2]! / 2)
  })
})

describe("setFades and sizeBlocks", () => {
  it("fades one side out as the other comes in", () => {
    const p = buildMorphPlan(overview(), child(), 0)!
    setFades(p, 0.25)
    expect(p.fadeOut[0]!.style.opacity).toBe("0.75")
    expect(p.fadeIn[0]!.style.opacity).toBe("0.25")
  })

  it("scales each block about its own centre, and clears it near 1", () => {
    const group = overview().annotations.querySelector<SVGGElement>("g[data-drilldown-blocks]")!
    const block = group.querySelector("g[data-drilldown-block]")!
    sizeBlocks(group, 2)
    expect(block).toHaveAttribute("transform", "translate(12 11) scale(2) translate(-12 -11)")
    sizeBlocks(group, 1.001)
    expect(block).not.toHaveAttribute("transform")
    sizeBlocks(group, Number.NaN)
    expect(block).not.toHaveAttribute("transform")
  })
})

describe("Transitions", () => {
  let host: TransitionHost & { gen: number }
  let transitions: Transitions
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => setTimeout(cb, 16))
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id))
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const ov = overview()
    host = {
      gen: 0,
      overview: ov,
      layersHost: document.createElement("div"),
      fitScale: () => 1,
      blocksGen: () => host.gen,
    }
    transitions = new Transitions(host)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    warn.mockRestore()
  })

  it("caches a plan per parent, and a refusal too", () => {
    const local = child()
    const plan = transitions.planFor("c", local)
    expect(plan).not.toBeNull()
    expect(transitions.planFor("c", local)).toBe(plan)
    expect(transitions.planFor("x", child({ flipY: false }))).toBeNull()
    expect(transitions.planFor("x", child())).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it("keeps one morph layer attached at a time", () => {
    const a = document.createElement("div")
    const b = document.createElement("div")
    transitions.attach(a)
    transitions.attach(b)
    expect([...host.layersHost.children]).toEqual([b])
    transitions.detach()
    expect(host.layersHost.children).toHaveLength(0)
  })

  it("runs a drill forwards to the end", async () => {
    const plan = transitions.planFor("c", child())!
    const done = transitions.run(plan, true)
    await vi.advanceTimersByTimeAsync(MORPH_MS + 100)
    await expect(done).resolves.toBe("done")
    expect(plan.fadeIn[0]!.style.opacity).toBe("1")
    // By the end the drawing is in the child's frame, so the camera is on its box.
    const vb = plan.svg.getAttribute("viewBox")!.split(" ").map(Number)
    plan.layer.render.forEach((v, i) => expect(vb[i]).toBeCloseTo(v))
  })

  it("runs a drill backwards to the country", async () => {
    const plan = transitions.planFor("c", child())!
    const done = transitions.run(plan, false)
    await vi.advanceTimersByTimeAsync(MORPH_MS + 100)
    await expect(done).resolves.toBe("done")
    expect(plan.fadeOut[0]!.style.opacity).toBe("1")
  })

  it("cancels the running transition when a new one starts", async () => {
    const plan = transitions.planFor("c", child())!
    const first = transitions.run(plan, true)
    await vi.advanceTimersByTimeAsync(100)
    const second = transitions.run(plan, false)
    await expect(first).resolves.toBe("cancelled")
    await vi.advanceTimersByTimeAsync(MORPH_MS + 100)
    await expect(second).resolves.toBe("done")
  })

  it("jumps to the end for a reader who asked for reduced motion", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    const plan = transitions.planFor("c", child())!
    const done = transitions.run(plan, true)
    await vi.advanceTimersByTimeAsync(20)
    await expect(done).resolves.toBe("done")
  })

  it("crosses from one map to another, swapping plans halfway", async () => {
    const outPlan = transitions.planFor("c", child())!
    const inPlan = transitions.planFor("c2", child({ parentId: "c2" }))!
    transitions.attach(outPlan.el)
    const done = transitions.cross(outPlan, inPlan)
    await vi.advanceTimersByTimeAsync(MORPH_MS * 2)
    await expect(done).resolves.toBe("done")
    expect(host.layersHost).toContainElement(inPlan.el)
    expect(host.layersHost).not.toContainElement(outPlan.el)
    expect(inPlan.fadeIn[0]!.style.opacity).toBe("1")
  })

  it("re-takes the block clones after a redraw", () => {
    const local = child()
    const plan = transitions.planFor("c", local)!
    const before = plan.blocksIn.firstChild
    host.gen++
    transitions.render(plan, 0.5, plan.vbStart)
    expect(plan.blocksGen).toBe(1)
    expect(plan.blocksIn.firstChild).not.toBe(before)
    expect(plan.blocksIn.querySelectorAll("g[data-drilldown-block]")).toHaveLength(1)
  })

  it("settles without drawing the last frame when the clock jumps past the limit", async () => {
    const plan = transitions.planFor("c", child())!
    const primed = plan.svg.getAttribute("viewBox")
    let now = 0
    vi.spyOn(performance, "now").mockImplementation(() => now)
    const done = transitions.run(plan, true)
    // A tab left in the background: the next frame comes long after the run should have ended.
    now = MORPH_MS * 5 + 1
    await vi.advanceTimersByTimeAsync(20)
    await expect(done).resolves.toBe("done")
    // The fades are put at the end, but the frame itself is left where it was.
    expect(plan.fadeIn[0]!.style.opacity).toBe("1")
    expect(plan.svg.getAttribute("viewBox")).toBe(primed)
  })

  it("dispose stops the run, takes the layer down and forgets the plans", async () => {
    const plan = transitions.planFor("c", child())!
    transitions.attach(plan.el)
    const run = transitions.run(plan, true)
    transitions.dispose()
    await expect(run).resolves.toBe("cancelled")
    expect(host.layersHost).not.toContainElement(plan.el)
    expect(transitions.planFor("c", child())).not.toBe(plan)
  })
})
