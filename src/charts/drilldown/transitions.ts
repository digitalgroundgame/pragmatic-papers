/**
 * Drill transitions: the overview's shapes travelling into a child map's (a vertex morph),
 * with everything that has no partner crossfading and the camera flying alongside.
 *
 * A plan is built once per child map and cached; `Transitions` plays plans forwards (drill
 * in), backwards (drill out) or one into another (cross), one at a time.
 */
import { caf, nowMs, raf, reducedMotion, svgEl } from "./dom"
import { flipConstant, padViewBox, viewBoxAttr } from "./geometry"
import {
  buildMorphPairs,
  crossApexViewBox,
  easeInCubic,
  easeInOutCubic,
  easeOutCubic,
  frameForContent,
  frameScale,
  frameTransform,
  lerpInto,
  lerpViewBox,
  MORPH_MIN_COMMIT_MS,
  MORPH_MS,
  type MorphPair,
  type MorphSource,
  pullbackViewBox,
  serializePath,
  subpathBounds,
  zoomProgress,
  zoomViewBox,
} from "./morph"
import type { ViewBox } from "./types"

/** What a transition reads from a map layer. `render` is read live, never captured. */
export interface MorphLayer {
  readonly shapes: SVGGElement
  readonly annotations: SVGGElement
  readonly viewBox: ViewBox
  readonly render: ViewBox
  readonly flipY: boolean
  /** How many export units make one of this layer's (`DrilldownAsset.step`). */
  readonly step: number
  readonly parentId: string | null
}

export interface MorphPlan {
  el: HTMLElement
  svg: SVGSVGElement
  pairs: (MorphPair & { node: SVGPathElement })[]
  vbStart: number[]
  /** Read live, never captured: a child's box is re-cut whenever the viewport changes. */
  layer: MorphLayer
  /**
   * The paired shapes' extent in each frame — how far the drawing has moved by any point.
   * `contentTo` is in the overview's grid, the one the paired shapes travel in;
   * `localContent` is the same extent in the child's own units, which its own shapes, its
   * blocks and its camera box are in.
   */
  contentFrom: number[]
  contentTo: number[]
  localContent: number[]
  /** Cloned seat blocks, and the drawing they were taken from, so a redraw can be noticed. */
  blocksOut: SVGGElement
  blocksIn: SVGGElement
  blocksGen: number
  fadeOut: SVGGElement[]
  fadeIn: SVGGElement[]
}

export type RunResult = "done" | "cancelled"

export interface TransitionHost {
  readonly overview: MorphLayer
  /** Where the morph layer is appended. */
  readonly layersHost: HTMLElement
  /** The px-per-unit a viewBox letterboxes to in the current viewport. */
  fitScale(vb: readonly number[]): number
  /** Bumped by every block redraw, so a plan in flight can notice its clones went stale. */
  blocksGen(): number
}

/** The key a shape pairs by across the two files. */
function sourceKey(p: SVGPathElement, layer: MorphLayer, deco: { n: number }): string {
  const role = p.getAttribute("data-role")
  if (role === "outline") return `outline:${p.getAttribute("data-outline-for")}`
  if (role === "decorative") return `deco:${layer.parentId ?? "overview"}:${deco.n++}`
  return `shape:${p.getAttribute("data-region-id")}`
}

export function morphSources(layer: MorphLayer): MorphSource[] {
  const deco = { n: 0 }
  return [...layer.shapes.querySelectorAll<SVGPathElement>("path[data-role]")].map((p) => {
    const key = sourceKey(p, layer, deco)
    // Only a region's own shape can be an inset; outlines and decoration never are.
    const inset = key.startsWith("shape:") && p.getAttribute("data-inset") === "true"
    return { key, d: p.getAttribute("d") ?? "", inset }
  })
}

/** Replace a fade group's blocks with a fresh clone of a layer's. */
function copyBlocks(from: MorphLayer, into: SVGGElement): void {
  into.replaceChildren()
  const blocks = from.annotations.querySelector("g[data-drilldown-blocks]")
  if (blocks) into.appendChild(blocks.cloneNode(true))
}

/**
 * The overview's shapes paired with a child map's, as one SVG ready to play, or null when
 * the two can't morph (no shared outlines, or the files flip Y differently): the caller
 * crossfades instead.
 */
export function buildMorphPlan(
  overview: MorphLayer,
  local: MorphLayer,
  blocksGen: number,
): MorphPlan | null {
  const pairing = buildMorphPairs(
    morphSources(overview),
    morphSources(local),
    overview.flipY ? flipConstant(overview.viewBox) : 0,
    local.flipY ? flipConstant(local.viewBox) : 0,
  )
  if (!pairing) return null
  if (!overview.flipY || !local.flipY) return null // mixed conventions: crossfade instead
  // The paired shapes in the child's own units, measured before they are rescaled below.
  const localContent = subpathBounds(pairing.pairs.map((pr) => pr.end))
  // Each file is rounded to its own grid, so a child's units can be a tenth of the
  // overview's. The camera's flight assumes the paired shapes keep roughly their size, as
  // they do in the export's units, so their ends are put back on the overview's grid.
  const grid = local.step / overview.step
  if (grid !== 1)
    for (const pr of pairing.pairs)
      for (const sub of pr.end) for (let i = 0; i < sub.length; i++) sub[i]! *= grid

  const attrsByKey = new Map<string, SVGPathElement>()
  for (const layer of [overview, local]) {
    const deco = { n: 0 }
    for (const p of layer.shapes.querySelectorAll<SVGPathElement>("path[data-role]")) {
      const key = sourceKey(p, layer, deco)
      if (!attrsByKey.has(key) || layer === local) attrsByKey.set(key, p)
    }
  }
  const cloneFor = (key: string, d: string): SVGPathElement => {
    const src = attrsByKey.get(key)
    const node = src ? (src.cloneNode(false) as SVGPathElement) : svgEl("path")
    for (const a of ["id", "tabindex", "role", "aria-label", "data-selected", "data-hover"])
      node.removeAttribute(a)
    node.setAttribute("d", d)
    return node
  }

  const vbStart = padViewBox(overview.viewBox)
  const svg = svgEl("svg", {
    "data-drilldown-morph": "",
    viewBox: viewBoxAttr(vbStart),
    preserveAspectRatio: "xMidYMid meet",
    overflow: "visible",
    "aria-hidden": "true",
  })
  // Fading elements are grouped so the opacity lives on the group: opacity < 1 forces a
  // transparency layer the size of the element's bounds, and ~100 of them per morph dragged.
  const shapesOut = svgEl("g", { "data-morph-fade": "out" })
  const shapesMorph = svgEl("g")
  const shapesIn = svgEl("g", { "data-morph-fade": "in" })
  const blocksOut = svgEl("g", { "data-morph-fade": "out" })
  const blocksIn = svgEl("g", { "data-morph-fade": "in" })
  svg.append(shapesOut, shapesMorph, shapesIn, blocksOut, blocksIn)

  const pairs: MorphPlan["pairs"] = pairing.pairs.map((pr) => {
    const node = cloneFor(pr.key, serializePath(pr.start))
    shapesMorph.appendChild(node)
    return { ...pr, node }
  })
  for (const f of pairing.fadeOut) shapesOut.appendChild(cloneFor(f.key, f.d))
  for (const f of pairing.fadeIn) shapesIn.appendChild(cloneFor(f.key, f.d))
  // Seat blocks belong to one view and live in unflipped annotation coordinates, so they
  // crossfade too, riding the interpolating viewBox glued to their own map.
  copyBlocks(overview, blocksOut)
  copyBlocks(local, blocksIn)

  const el = document.createElement("div")
  el.setAttribute("data-drilldown-layer", "morph")
  el.appendChild(svg)
  // The same shapes measured in both files: the two are projected separately, and this is
  // the only thing that says where one frame sits inside the other.
  const contentFrom = subpathBounds(pairs.map((pr) => pr.start))
  const contentTo = subpathBounds(pairs.map((pr) => pr.end))
  if (!contentFrom || !contentTo || !localContent) return null
  return {
    el,
    svg,
    pairs,
    vbStart,
    layer: local,
    contentFrom,
    contentTo,
    localContent,
    blocksOut,
    blocksIn,
    blocksGen,
    fadeOut: [shapesOut, blocksOut],
    fadeIn: [shapesIn, blocksIn],
  }
}

/** A plan's own destination in the overview's coordinates, which is where a flight aims. */
export function destOf(plan: MorphPlan): number[] {
  return pullbackViewBox(plan.layer.render, plan.contentFrom, plan.localContent)
}

/**
 * A child map's end of a flight, cut down to what the reader is actually looking at.
 *
 * The camera is put back to the whole map before a transition — the blocks have to be
 * redrawn at one scale, and the plan's clones taken at that scale — but where the reader was
 * is still where the movement should begin. Without this, choosing a circuit from a map
 * zoomed twice snapped out to the whole country and only then flew in.
 */
export function zoomedDestOf(plan: MorphPlan, box: readonly number[] | null): number[] | undefined {
  return box ? pullbackViewBox(box, plan.contentFrom, plan.localContent) : undefined
}

/**
 * Where the camera sits at `u` of a plan's morph, in the frame the drawing has reached.
 *
 * `wide` and `dest` are both ends of the flight, in the overview's coordinates. The defaults
 * are the whole country and the whole child map; a reader who has moved the camera hands in
 * where they actually are. `layer.render` is read every frame rather than captured: a child's
 * gutter is solved against the viewport's width, which the side panels change mid-flight.
 */
export function cameraFor(
  plan: MorphPlan,
  u: number,
  wide: readonly number[] = plan.vbStart,
  dest: readonly number[] = destOf(plan),
): number[] {
  // The content tracker rides the same rate as the camera's own zoom (`f`), not raw `u`, or
  // the frame spends most of the flight zoomed in on a point that hasn't caught up yet.
  const f = zoomProgress(wide[2]!, dest[2]!, u)
  return frameForContent(zoomViewBox(wide, dest, u), plan.contentFrom, plan.contentTo, f)
}

export function setFades(plan: MorphPlan, u: number): void {
  for (const n of plan.fadeOut) n.style.opacity = String(1 - u)
  for (const n of plan.fadeIn) n.style.opacity = String(u)
}

/**
 * Hold a group's seat blocks at the size they were drawn to be, whatever the camera is doing.
 * A block is sized in map units to come out at a fixed number of CSS px on its own map, and
 * a morph crosses a fivefold zoom away from that. Scaled about its own centre, so only the
 * size moves.
 */
export function sizeBlocks(group: SVGGElement, factor: number): void {
  const near = !Number.isFinite(factor) || Math.abs(factor - 1) < 0.002
  for (const block of group.querySelectorAll<SVGGElement>("g[data-drilldown-block]")) {
    if (near) {
      block.removeAttribute("transform")
      continue
    }
    // The hit rect spans the block, so its middle is the block's — and it is plain attribute
    // arithmetic, which a layer that has never been laid out can still answer.
    const hit = block.querySelector("rect[data-block-hit]")
    if (!hit) continue
    const cx = Number(hit.getAttribute("x")) + Number(hit.getAttribute("width")) / 2
    const cy = Number(hit.getAttribute("y")) + Number(hit.getAttribute("height")) / 2
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue
    block.setAttribute(
      "transform",
      `translate(${cx} ${cy}) scale(${factor}) translate(${-cx} ${-cy})`,
    )
  }
}

/** Plays morph plans, one at a time: a new run cancels the one before it. */
export class Transitions {
  private readonly plans = new Map<string, MorphPlan | null>()
  private layer: HTMLElement | null = null
  private frameId: number | null = null
  private cancelRun: (() => void) | null = null

  constructor(private readonly host: TransitionHost) {}

  /** Cached per parent; a null result is cached too — a view that cannot morph is not re-checked. */
  planFor(parentId: string, local: MorphLayer): MorphPlan | null {
    if (!this.plans.has(parentId)) {
      const plan = buildMorphPlan(this.host.overview, local, this.host.blocksGen())
      if (!plan)
        console.warn(`[interactive-map] ${parentId}: vertex morph unavailable → zoom + crossfade`)
      this.plans.set(parentId, plan)
    }
    const plan = this.plans.get(parentId) ?? null
    // Reset to the country, transforms and all, so an unprimed plan never paints a stale frame.
    if (plan) this.render(plan, 0, cameraFor(plan, 0))
    return plan
  }

  /** Draw a plan at `u`, seen through `vb`. */
  render(plan: MorphPlan, u: number, vb: readonly number[]): void {
    this.syncBlocks(plan)
    for (const pr of plan.pairs) {
      lerpInto(pr.start, pr.end, pr.work, u)
      // A place more than whole units: by the end the shapes are drawn at the child's scale,
      // and a whole unit of the overview's grid can be several of the child's.
      pr.node.setAttribute("d", serializePath(pr.work, 1))
    }
    // The paired shapes define the frame; each file's own shapes and blocks are a whole
    // projection away from it, so they are placed into it rather than left where they were.
    const blended = lerpViewBox(plan.contentFrom, plan.contentTo, u)
    for (const n of plan.fadeOut)
      n.setAttribute("transform", frameTransform(plan.contentFrom, blended))
    for (const n of plan.fadeIn)
      n.setAttribute("transform", frameTransform(plan.localContent, blended))
    // Blocks are the exception to riding the frame: they are sized in px, not in map units.
    const fit = (box: readonly number[]): number => this.host.fitScale(box)
    const shown = fit(vb)
    sizeBlocks(plan.blocksOut, fit(plan.vbStart) / (frameScale(plan.contentFrom, blended) * shown))
    sizeBlocks(
      plan.blocksIn,
      fit(plan.layer.render) / (frameScale(plan.localContent, blended) * shown),
    )
    plan.svg.setAttribute("viewBox", vb.join(" "))
    setFades(plan, u)
  }

  /**
   * Take the block groups again if either layer has redrawn its own since the plan was built.
   * A block's size runs off the viewport's width, which the side panels change while a
   * transition is running, and the clone would hand over to blocks of a different size.
   */
  private syncBlocks(plan: MorphPlan): void {
    const gen = this.host.blocksGen()
    if (plan.blocksGen === gen) return
    plan.blocksGen = gen
    copyBlocks(this.host.overview, plan.blocksOut)
    copyBlocks(plan.layer, plan.blocksIn)
  }

  attach(el: HTMLElement): void {
    if (this.layer && this.layer !== el) this.layer.remove()
    this.layer = el
    if (!el.isConnected) this.host.layersHost.appendChild(el)
  }

  detach(): void {
    this.layer?.remove()
    this.layer = null
  }

  cancel(): void {
    this.cancelRun?.()
  }

  /** Stop, take the layer down and forget every plan. */
  dispose(): void {
    this.cancel()
    this.detach()
    this.plans.clear()
  }

  /**
   * Drive `step(t)` once a frame until `t` reaches 1, at most once per
   * `MORPH_MIN_COMMIT_MS`. The last frame always commits, so the end state is exact. A clock
   * that jumps past `giveUpMs` between frames (a tab left in the background) settles at once
   * through `finish`, without drawing the last frame.
   */
  private loop(
    dur: number,
    giveUpMs: number,
    step: (t: number) => void,
    finish: () => void,
  ): Promise<RunResult> {
    this.cancel()
    return new Promise((resolve) => {
      const settle = (how: RunResult): void => {
        if (how === "cancelled" && this.frameId !== null) caf(this.frameId)
        this.frameId = null
        this.cancelRun = null
        resolve(how)
      }
      this.cancelRun = () => settle("cancelled")
      const t0 = nowMs()
      let lastCommit = -Infinity
      const frame = (): void => {
        const elapsed = nowMs() - t0
        if (elapsed > giveUpMs) {
          finish()
          settle("done")
          return
        }
        const t = dur > 0 ? Math.min(1, elapsed / dur) : 1
        if (t < 1 && elapsed - lastCommit < MORPH_MIN_COMMIT_MS) {
          this.frameId = raf(frame)
          return
        }
        lastCommit = elapsed
        step(t)
        if (t < 1) this.frameId = raf(frame)
        else settle("done")
      }
      this.frameId = raf(frame)
    })
  }

  /** Resolves "done" if it ran to the end, or "cancelled" if a newer transition took over. */
  run(
    plan: MorphPlan,
    forward: boolean,
    view: { wide?: readonly number[]; dest?: readonly number[] } = {},
  ): Promise<RunResult> {
    return this.loop(
      reducedMotion() ? 0 : MORPH_MS,
      MORPH_MS * 5,
      (t) => {
        const u = forward ? easeInOutCubic(t) : 1 - easeInOutCubic(t)
        this.render(plan, u, cameraFor(plan, u, view.wide, view.dest))
      },
      () => setFades(plan, forward ? 1 : 0),
    )
  }

  /**
   * The two halves of a crossing, run as one movement: the map being left played backwards to
   * the country, then the country forwards into the map being entered. At the join both plans
   * are drawing the overview, so the swap is invisible. The camera follows one curve through.
   */
  cross(outPlan: MorphPlan, inPlan: MorphPlan, outDest?: readonly number[]): Promise<RunResult> {
    // Longer than one morph, shorter than the two it replaces.
    const dur = reducedMotion() ? 0 : Math.round(MORPH_MS * 1.75)
    // Both halves pull back to the same view, or the swap would be a jump — and only as far
    // as it takes to hold both maps, since the whole country is usually a detour.
    const leaving = outDest ?? destOf(outPlan)
    const apex = crossApexViewBox(leaving, destOf(inPlan), outPlan.vbStart)
    let showingIn = false
    return this.loop(
      dur,
      dur * 5 + MORPH_MS,
      (t) => {
        const half = t < 0.5
        const plan = half ? outPlan : inPlan
        if (!half && !showingIn) {
          showingIn = true
          this.attach(inPlan.el)
          outPlan.el.remove()
        }
        // Eased at the outer ends only: the halves leave and arrive at rest, and cross the
        // country at full speed.
        const p = half ? easeInCubic(t / 0.5) : easeOutCubic((t - 0.5) / 0.5)
        // Each half is its own drill flown one way or the other, so both are the country at u = 0.
        const u = half ? 1 - p : p
        this.render(plan, u, cameraFor(plan, u, apex, half ? leaving : undefined))
      },
      () => setFades(inPlan, 1),
    )
  }
}
