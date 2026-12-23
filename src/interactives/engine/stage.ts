import {
  boxesCentre,
  type Camera,
  cameraViewBox,
  clientToBox,
  fitScale,
  holdCamera,
  lerpCamera,
  panCamera,
  wholeCamera,
  ZOOM_MAX,
  zoomCameraAbout,
} from "./camera"
import { flipConstant, flipTransform, padViewBox, viewBoxAttr } from "./geometry"
import { easeInOutCubic, largestSubpathCentre, parsePathAbs, serializePath } from "./morph"
import {
  blockContext,
  blockIn,
  blockScale,
  BlockScaler,
  blockWidthPx,
  buildBlock,
  type BlockContext,
  COMPACT_MAP_PX,
  cutPlinths,
  parseAnchor,
  toAnchor,
} from "./blocks"
import { clusterOf, type MeasuredMember, placeCluster } from "./cluster"
import { caf, cssEscape, nowMs, raf, reducedMotion, svgEl } from "./dom"
import { HoverIntent, partitionMarks, type Point } from "./hover"
import { wireInput } from "./input"
import type { EditorHost, LayoutEditor } from "./layoutEditor"
import { cameraFor, Transitions, zoomedDestOf } from "./transitions"
import type { DrilldownAsset, RegionIndex, SeatBlockConfig, ViewBox } from "./types"

export type LayerState = "visible" | "hidden" | "hidden-hard" | "fade-out" | "fading" | "fade-in"

/** Where a drag happened. `writable` is false when the position is computed, not declared. */
export interface DragOrigin {
  layer: string
  writable: boolean
}

export interface StageCallbacks {
  onHover(regionId: string | null, point: { x: number; y: number } | null): void
  /** `via` lets the client move keyboard focus into the pane a keyboard selection opened. */
  onSelect(regionId: string, via: "pointer" | "keyboard"): void
  /** Only while layout editing is on: an editor has dragged a seat block to a new place. */
  onAnchorMoved?(regionId: string, at: [number, number], where: DragOrigin): void
  /** Only while layout editing is on: an editor has nudged a region's shapes. */
  onRegionMoved?(regionId: string, by: [number, number], where: DragOrigin): void
  /** A second press put something back where the files say it goes. */
  onLayoutReset?(regionId: string, where: DragOrigin): void
  /** How far the camera has moved in, so the controls can say whether there is a way back. */
  onCamera?(zoom: number): void
}

export interface StageOptions {
  /** The element that sizes the map; layers are letterboxed inside it. */
  viewport: HTMLElement
  /** The server-rendered overview layer (`[data-drilldown-layer="overview"]`). */
  overviewLayer: HTMLElement
  /** Where imperative layers (child views, morph) are appended. */
  layersHost: HTMLElement
  overviewViewBox: ViewBox
  flipY: boolean
  /** The overview's grid (`DrilldownAsset.step`); absent means 1. */
  overviewStep?: number
  regions: RegionIndex
  seats: SeatBlockConfig | null
  callbacks: StageCallbacks
}

interface Layer {
  el: HTMLElement
  svg: SVGSVGElement
  shapes: SVGGElement
  annotations: SVGGElement
  overlay: SVGPathElement
  /** Hover mark for the parts an outline would swallow whole. */
  overlayTiny: SVGPathElement
  /** The selected region's outline: the same mark as the hover one, but it stays. */
  selectedOverlay: SVGPathElement
  /** Raw (unpadded) viewBox. */
  viewBox: ViewBox
  /** The viewBox actually on the element: padded, and widened by `gutter` on the left. */
  render: ViewBox
  /** Map units reserved left of the map for the parent's own seat block; 0 on the overview. */
  gutter: number
  flipY: boolean
  /** How many export units make one of this layer's (`DrilldownAsset.step`). */
  step: number
  /** Overview: null. Child view: the drilled parent. */
  parentId: string | null
  /** Where a cluster put its members, worked out from their measured sizes. */
  clusterAnchors: Map<string, [number, number]>
}

/** Under a fiftieth of a px on screen is not a move; it is arithmetic that did not quite land. */
const CLUSTER_EPSILON_PX = 0.02
const NOMINAL_MAP_PX = 900
/** How far in the camera can be pushed, and how far one press takes it. */
export { ZOOM_MAX }
export const ZOOM_STEP = 1.5
/** Where the camera lands on a court that has no territory to be found by. */
const FOCUS_ZOOM = 1.8
/** How long the camera takes to fly somewhere it was sent, rather than dragged. */
const CAMERA_MS = 340
/** How far one press of the arrow keys moves the map, as a fraction of the frame. */
const KEY_PAN_FRACTION = 0.18
/** Breathing room either side of the parent's seat block in its gutter, in CSS px. */
const PARENT_GUTTER_MARGIN_PX = 18
/**
 * Extra headroom above a child map, as a fraction of its (already padded) height. A seat
 * block grows upward from its anchor, and a region anchored near the true top of its map —
 * Northern Alabama's, on the Eleventh Circuit's — reaches past the shared edge pad
 * (`VIEWBOX_PAD_FRACTION`) and crowds the viewport's own edge. The overview has no blocks
 * anchored that tight to its own bounds, so this is child views only.
 */
const CHILD_TOP_PAD_FRACTION = 0.05

/**
 * Imperative owner of everything inside the map viewport that React must not touch: the
 * adopted overview SVG's overlay and seat blocks, the lazily built child layers, and the
 * morph layer between them. React renders the shell around it and drives it from effects.
 */
export class MapStage {
  private readonly opts: StageOptions
  private readonly overview: Layer
  private readonly locals = new Map<string, Layer>()
  private readonly transitions: Transitions
  /** Bumped by every block redraw, so a morph in flight can notice its clones went stale. */
  private blocksGen = 0
  /** The layout tools, while `?debug=layout` has loaded them. */
  private editor: LayoutEditor<Layer> | null = null
  private regions: RegionIndex
  private selected: string | null = null
  /** Which region the pointer means, behind the forgiveness delay (`HoverIntent`). */
  private readonly hover = new HoverIntent<Layer>((layer, id, point) =>
    this.drawHover(layer, id, point),
  )
  private view: { parentId: string | null } = { parentId: null }
  /**
   * Null while the whole map is on screen. One camera and not one per layer: only one map is
   * ever on screen, and moving resets it.
   */
  private camera: Camera | null = null
  /** Whether the camera was sent somewhere rather than driven there, so it can be taken back. */
  private cameraAuto = false
  private cameraRAF: number | null = null
  private readonly scaler = new BlockScaler()
  private readonly disposers: (() => void)[] = []
  private resizeObserver: ResizeObserver | null = null
  private destroyed = false

  constructor(opts: StageOptions) {
    this.opts = opts
    this.regions = opts.regions
    const svg = opts.overviewLayer.querySelector<SVGSVGElement>("svg[data-drilldown-overview]")
    if (!svg) throw new Error("drilldown stage: overview layer has no svg")
    // The overview is server-rendered by DrilldownOverviewSvg, which pads and never gutters.
    this.overview = this.adopt(
      opts.overviewLayer,
      svg,
      opts.overviewViewBox,
      { vb: padViewBox(opts.overviewViewBox), gutter: 0 },
      opts.flipY,
      opts.overviewStep ?? 1,
      null,
    )
    this.setLayerState(this.overview, "visible")
    this.wire(this.overview)
    this.transitions = new Transitions({
      overview: this.overview,
      layersHost: opts.layersHost,
      fitScale: (vb) => this.fitScale(vb),
      blocksGen: () => this.blocksGen,
    })
    if (typeof ResizeObserver === "function") {
      this.resizeObserver = new ResizeObserver(() => this.refreshBlocks())
      this.resizeObserver.observe(opts.viewport)
    }
  }

  destroy(): void {
    this.destroyed = true
    this.hover.dispose()
    this.cancelCameraFlight()
    this.transitions.dispose()
    this.resizeObserver?.disconnect()
    for (const d of this.disposers) d()
    this.disposers.length = 0
    for (const layer of this.locals.values()) layer.el.remove()
    this.locals.clear()
    // Leave the server-rendered overview exactly as React rendered it.
    this.overview.overlay.remove()
    this.overview.selectedOverlay.remove()
    this.overview.annotations.replaceChildren()
    this.overview.el.removeAttribute("data-state")
    for (const p of this.overview.shapes.querySelectorAll("[data-selected],[data-hover],[role]")) {
      p.removeAttribute("data-selected")
      p.removeAttribute("data-hover")
      p.removeAttribute("role")
    }
  }

  // ---- public API --------------------------------------------------------------------------

  get currentParent(): string | null {
    return this.view.parentId
  }

  setRegions(regions: RegionIndex): void {
    this.regions = regions
  }

  /**
   * Hand the stage the layout tools, or take them away (null). Nothing here is a secret —
   * every anchor is already in the payload the page ships — the gate only keeps the
   * furniture still for a reader who did not ask. Taking them away puts every shape back.
   */
  setLayoutEditor(editor: LayoutEditor<Layer> | null): void {
    if (this.editor === editor) return
    const previous = this.editor
    this.editor = editor
    for (const layer of this.allLayers()) {
      layer.annotations.toggleAttribute("data-drilldown-layout-editing", editor !== null)
    }
    previous?.dispose()
  }

  /** What the layout tools may reach into, for `new LayoutEditor(stage.editorHost())`. */
  editorHost(): EditorHost<Layer> {
    return {
      layers: () => this.allLayers(),
      anchorOf: (layer, id) => this.anchorOf(layer, id),
      inGutter: (layer, id) => this.gutterAnchor(layer, id) !== null,
      scaleOf: (layer) => this.fitScale(this.cameraBox(layer)),
      clusters: () => this.opts.seats?.clusters,
      refreshBlocks: () => this.refreshBlocks(),
      refreshMarks: (layer) => this.refreshMarks(layer),
      callbacks: this.opts.callbacks,
    }
  }

  /** Put the marks back over the shapes: they are separate paths, so a drag leaves them. */
  private refreshMarks(layer: Layer): void {
    if (this.hover.current) {
      const marks = this.overlayPathsFor(layer, this.hover.current)
      layer.overlay.setAttribute("d", marks.outline)
      layer.overlayTiny.setAttribute("d", marks.tiny)
    }
    if (this.selected) {
      layer.selectedOverlay.setAttribute("d", this.overlayPathsFor(layer, this.selected).outline)
    }
  }

  /**
   * Where a block is drawn now, whatever decided it — a drag, the gutter, the profile, a fact
   * or the shape's own centre — in the frame the anchors themselves are written in.
   */
  private anchorOf(layer: Layer, regionId: string): [number, number] | null {
    const seats = this.opts.seats
    const moved = this.editor?.movedAnchor(layer, regionId)
    if (moved) return moved
    const gutter = this.gutterAnchor(layer, regionId)
    if (gutter) return gutter
    // Where the group put it. A member's own declared anchor is not consulted: in a cluster
    // the distance to the others is the point, and that only holds at one width.
    const placed = layer.clusterAnchors.get(regionId)
    if (placed) return placed
    const declared =
      toAnchor(seats?.anchors?.[regionId]) ??
      (seats?.anchorFact ? parseAnchor(this.regions.byId[regionId]?.facts[seats.anchorFact]) : null)
    if (declared) return declared
    // Before the first layout a member is drawn on the one the group hangs from, to be
    // measured; the placement that follows moves it off.
    const cluster = clusterOf(seats?.clusters, regionId)
    if (cluster && cluster.anchor !== regionId) return this.anchorOf(layer, cluster.anchor)
    return this.shapeAnchor(layer, regionId)
  }

  renderBlocks(regionIds: string[]): void {
    const local = this.view.parentId ? this.locals.get(this.view.parentId) : undefined
    const target = local ?? this.overview
    this.drawBlocks(target, regionIds)
    if (local) this.drawBlocks(this.overview, [])
  }

  setSelected(regionId: string | null): void {
    this.selected = regionId
    for (const layer of this.allLayers()) {
      // A child map's own parent is its backdrop, not one of the choices on it: selecting the
      // circuit lights the seat block in its gutter, it does not flood the whole map.
      const backdrop = layer.parentId !== null && layer.parentId === regionId
      let drawn = false
      for (const p of layer.shapes.querySelectorAll<SVGPathElement>("path[data-region-id]")) {
        const covers =
          regionId !== null &&
          !(backdrop && p.getAttribute("data-role") === "parent") &&
          this.covers(layer, p, regionId)
        if (covers) {
          p.setAttribute("data-selected", "")
          drawn = true
        } else p.removeAttribute("data-selected")
      }
      // The neutral fill alone is quiet among the greys; the outline is what the eye catches.
      if (regionId !== null && drawn) {
        // Small parts already take the selected fill on the shape itself, so the selection's
        // outline is only ever the parts big enough to carry one.
        layer.selectedOverlay.setAttribute("d", this.overlayPathsFor(layer, regionId).outline)
        layer.selectedOverlay.setAttribute("data-visible", "")
      } else layer.selectedOverlay.removeAttribute("data-visible")
      this.highlightBlocks(layer)
    }
  }

  /** Whether a child view for this parent has real geometry (a parent with none keeps the overview). */
  hasGeometry(asset: DrilldownAsset): boolean {
    return asset.paths.some((p) => p.id)
  }

  async drillIn(
    parentId: string,
    asset: DrilldownAsset,
  ): Promise<"done" | "fallback" | "cancelled" | "no-geometry"> {
    if (this.destroyed) return "cancelled"
    // A region with no map of its own is read on the overview, where its children's blocks
    // are drawn, so opening one from another map is a journey back to the country.
    if (!this.hasGeometry(asset) || asset.viewBox === null) {
      this.resetCamera()
      if (this.view.parentId !== null) {
        if ((await this.drillOut()) === "cancelled") return "cancelled"
      } else {
        this.transitions.cancel()
        this.transitions.detach()
      }
      this.view = { parentId }
      return "no-geometry"
    }
    // Where the reader is looking, before the camera is put back: the flight starts there.
    const wide = this.cameraBox(this.overview).slice()
    this.resetCamera()
    const local = this.ensureLocalLayer(parentId, asset)
    this.view = { parentId }
    this.clearHover()
    this.setSelected(null)
    const plan = this.transitions.planFor(parentId, local)
    if (!plan) {
      this.transitions.cancel()
      this.transitions.detach()
      this.setLayerState(this.overview, "fade-out")
      this.setLayerState(local, "fading") // displayed but transparent, so the opacity can transition
      raf(() => {
        if (!this.destroyed && this.view.parentId === parentId) this.setLayerState(local, "fade-in")
      })
      return "fallback"
    }
    // Primed at the reader's own view, not at the country: the plan is cached and was last
    // left wherever its previous run ended, and attaching it unprimed paints that frame.
    this.transitions.render(plan, 0, cameraFor(plan, 0, wide))
    this.transitions.attach(plan.el)
    this.setLayerState(this.overview, "hidden-hard")
    this.setLayerState(local, "hidden")
    if ((await this.transitions.run(plan, true, { wide })) !== "done") return "cancelled"
    this.handoff(local, true)
    plan.el.remove()
    return "done"
  }

  /**
   * From one child map straight to another, without stopping at the country between them. The
   * shapes still travel through the overview — the two maps share no outline to morph between
   * — but the camera follows one curve through it rather than halting there.
   */
  async crossTo(
    parentId: string,
    asset: DrilldownAsset,
  ): Promise<"done" | "fallback" | "cancelled" | "no-geometry"> {
    if (this.destroyed) return "cancelled"
    const fromId = this.view.parentId
    const from = fromId ? this.locals.get(fromId) : undefined
    // Nothing to cross from, or nothing to cross to: the ordinary drill knows what to do.
    if (!fromId || !from || !this.hasGeometry(asset) || asset.viewBox === null) {
      return this.drillIn(parentId, asset)
    }
    const leaving = this.cameraBox(from).slice()
    this.resetCamera()
    const to = this.ensureLocalLayer(parentId, asset)
    const outPlan = this.transitions.planFor(fromId, from)
    const inPlan = this.transitions.planFor(parentId, to)
    if (!outPlan || !inPlan) return this.drillIn(parentId, asset)

    this.view = { parentId }
    this.clearHover()
    this.setSelected(null)
    // The reader is looking at `from`, and that is where the crossing starts.
    const outDest = zoomedDestOf(outPlan, leaving)
    this.transitions.render(outPlan, 1, cameraFor(outPlan, 1, undefined, outDest))
    this.transitions.attach(outPlan.el)
    this.setLayerState(this.overview, "hidden-hard")
    this.setLayerState(from, "hidden")
    this.setLayerState(to, "hidden")
    const how = await this.transitions.cross(outPlan, inPlan, outDest)
    if (how !== "done") return "cancelled"
    this.handoff(to, true)
    outPlan.el.remove()
    inPlan.el.remove()
    return "done"
  }

  async drillOut(): Promise<"done" | "fallback" | "cancelled"> {
    const parentId = this.view.parentId
    const local = parentId ? this.locals.get(parentId) : undefined
    const leaving = local ? this.cameraBox(local).slice() : null
    this.resetCamera()
    this.view = { parentId: null }
    this.clearHover()
    this.setSelected(null)
    const plan = parentId && local ? this.transitions.planFor(parentId, local) : null
    if (!plan) {
      this.transitions.cancel()
      this.transitions.detach()
      if (local) this.setLayerState(local, "hidden")
      this.setLayerState(this.overview, "visible")
      return "fallback"
    }
    const dest = zoomedDestOf(plan, leaving)
    this.transitions.render(plan, 1, cameraFor(plan, 1, undefined, dest))
    this.transitions.attach(plan.el)
    this.handoff(local!, false)
    if ((await this.transitions.run(plan, false, { dest })) !== "done") return "cancelled"
    this.setLayerState(this.overview, "visible")
    plan.el.remove()
    return "done"
  }

  // ---- camera ----------------------------------------------------------------------------

  /** The layer the reader is looking at. A parent with no map of its own keeps the overview. */
  private activeLayer(): Layer {
    return (this.view.parentId ? this.locals.get(this.view.parentId) : null) ?? this.overview
  }

  /** How far in the camera is, where 1 is the whole map. */
  get zoom(): number {
    return this.camera?.k ?? 1
  }

  /** The box actually on a layer's element: its own, cut down and moved by the camera. */
  private cameraBox(layer: Layer): ViewBox {
    const cam = this.camera
    // The camera points at one map. Its numbers are in that map's units and mean nothing on
    // any other, so every layer but the one on screen answers with its own box.
    if (!cam || layer !== this.activeLayer()) return layer.render
    return cameraViewBox(cam, layer.render)
  }

  /** Put every layer's box back on its element: the one being looked at moves, the rest rest. */
  private writeCamera(): void {
    for (const layer of this.allLayers()) {
      layer.svg.setAttribute("viewBox", viewBoxAttr(this.cameraBox(layer)))
    }
    this.opts.viewport.toggleAttribute("data-zoomed", this.zoom > 1)
  }

  private cancelCameraFlight(): void {
    if (this.cameraRAF !== null) caf(this.cameraRAF)
    this.cameraRAF = null
  }

  /**
   * Move the camera. A scale change redraws the seat blocks — they are sized to come out at a
   * constant number of CSS px — and a pan does not, which keeps dragging the map cheap.
   */
  private setCamera(next: Camera | null, opts: { auto?: boolean } = {}): void {
    if (this.destroyed) return
    const was = this.zoom
    this.camera = next && next.k > 1 ? holdCamera(next, this.activeLayer().render, ZOOM_MAX) : null
    this.cameraAuto = this.camera ? (opts.auto ?? false) : false
    this.writeCamera()
    if (Math.abs(this.zoom - was) > 0.001) {
      this.refreshBlocks()
      this.opts.callbacks.onCamera?.(this.zoom)
    }
  }

  /** Fly the camera somewhere, rather than putting it there. */
  private flyCamera(to: Camera, auto: boolean): void {
    this.cancelCameraFlight()
    const from = this.camera ?? wholeCamera(this.activeLayer().render)
    if (reducedMotion()) return void this.setCamera(to, { auto })
    const t0 = nowMs()
    const step = (): void => {
      const t = Math.min(1, (nowMs() - t0) / CAMERA_MS)
      const u = easeInOutCubic(t)
      this.setCamera(lerpCamera(from, to, u), { auto })
      this.cameraRAF = t < 1 ? raf(step) : null
    }
    step()
  }

  /** Move the map by a distance on screen, which is what an arrow key means. */
  panBy(dxPx: number, dyPx: number): void {
    const cam = this.camera
    if (!cam) return
    this.cancelCameraFlight()
    const scale = this.fitScale(this.cameraBox(this.activeLayer()))
    this.setCamera(panCamera(cam, dxPx, dyPx, scale))
  }

  /** One press of an arrow key, in CSS px. */
  get panStep(): number {
    const { cw, ch } = this.viewportPx()
    return Math.min(cw, ch) * KEY_PAN_FRACTION
  }

  /** The whole map again. */
  resetCamera(): void {
    this.cancelCameraFlight()
    this.setCamera(null)
  }

  /** Take back a camera the map sent somewhere; leave one the reader drove there alone. */
  clearSentCamera(): void {
    if (this.cameraAuto) this.resetCamera()
  }

  /** Step in or out about a point — the pointer, or the middle of the frame — holding it still. */
  zoomBy(factor: number, about?: { x: number; y: number }): void {
    this.cancelCameraFlight()
    const layer = this.activeLayer()
    const box = this.cameraBox(layer)
    const at = about ? this.pointIn(layer, about) : null
    this.setCamera(zoomCameraAbout(box, layer.render, this.zoom * factor, at))
  }

  /** A client point in a layer's drawn units, or null when the map is not on screen. */
  private pointIn(layer: Layer, at: { x: number; y: number }): [number, number] | null {
    return clientToBox(layer.svg.getBoundingClientRect(), this.cameraBox(layer), at)
  }

  /** Whether the map on screen draws this region at all, or only its seat block. */
  drawsShape(regionId: string): boolean {
    const layer = this.activeLayer()
    return layer.shapes.querySelector(`path[data-region-id="${cssEscape(regionId)}"]`) !== null
  }

  /**
   * Send the camera to a region's seat block, or to the whole group's when it belongs to one.
   * For a court with no territory that block is the only thing that answers "where is it".
   * The blocks do not grow with the zoom, so what changes is how much country is behind them.
   */
  focusOn(regionId: string, k: number = FOCUS_ZOOM): void {
    const layer = this.activeLayer()
    const ids = clusterOf(this.opts.seats?.clusters, regionId)?.rows.flat() ?? [regionId]
    const at = this.blockCentre(layer, ids)
    if (!at) return
    this.flyCamera({ k, cx: at[0], cy: at[1] }, true)
  }

  /** The middle of what a set of seat blocks covers, in the layer's drawn units. */
  private blockCentre(layer: Layer, regionIds: string[]): [number, number] | null {
    return boxesCentre(regionIds.map((id) => blockIn(layer.annotations, id)?.getBBox()))
  }

  // ---- layers --------------------------------------------------------------------------------

  private allLayers(): Layer[] {
    return [this.overview, ...this.locals.values()]
  }

  private adopt(
    el: HTMLElement,
    svg: SVGSVGElement,
    viewBox: ViewBox,
    render: { vb: ViewBox; gutter: number },
    flipY: boolean,
    step: number,
    parentId: string | null,
  ): Layer {
    const shapes = svg.querySelector<SVGGElement>("g[data-drilldown-shapes]")
    const annotations = svg.querySelector<SVGGElement>("g[data-drilldown-annotations]")
    if (!shapes || !annotations) throw new Error("drilldown stage: layer svg is missing its groups")
    svg.querySelectorAll("path[data-drilldown-overlay]").forEach((n) => n.remove())
    // Selection underneath: a hovered selected region reads as hovered, not as two lines.
    const selectedOverlay = svgEl("path", { "data-drilldown-overlay": "selected", d: "" })
    // Islands too small to carry a stroke are filled instead; under the stroked overlay, so a
    // region with both reads as one mark.
    const overlayTiny = svgEl("path", { "data-drilldown-overlay": "tiny", d: "" })
    const overlay = svgEl("path", { "data-drilldown-overlay": "", d: "" })
    shapes.append(selectedOverlay, overlayTiny, overlay)
    const layer: Layer = {
      el,
      svg,
      shapes,
      annotations,
      overlay,
      overlayTiny,
      selectedOverlay,
      viewBox,
      render: render.vb,
      gutter: render.gutter,
      clusterAnchors: new Map(),
      flipY,
      step,
      parentId,
    }
    // Only now is there a handler behind the shapes, so only now do they advertise as buttons.
    for (const p of shapes.querySelectorAll<SVGPathElement>("path[data-region-id]")) {
      if (this.targetOf(layer, p)) p.setAttribute("role", "button")
    }
    return layer
  }

  /** The viewport in CSS px, falling back to a nominal square while it is unmeasurable. */
  private viewportPx(): { cw: number; ch: number } {
    return {
      cw: this.opts.viewport.clientWidth || NOMINAL_MAP_PX,
      ch: this.opts.viewport.clientHeight || NOMINAL_MAP_PX,
    }
  }

  /** Rendered px a region's block takes across, margins included. Owes nothing to the projection. */
  private blockWidthPx(regionId: string): number {
    const seats = this.opts.seats
    const facts = this.regions.byId[regionId]?.facts
    if (!seats || !facts) return 0
    const px = blockWidthPx(seats, facts, this.viewportPx().cw < COMPACT_MAP_PX)
    return px > 0 ? px + 2 * PARENT_GUTTER_MARGIN_PX : 0
  }

  /**
   * A child map reserves a gutter down its left for the parent's own seat block. The map is
   * letterboxed into what is left, so the reservation solves for the shrink it causes:
   * widening the viewBox scales the map down, which would otherwise eat the room it made.
   */
  private renderBox(raw: ViewBox, parentId: string | null): { vb: ViewBox; gutter: number } {
    const [px, py, pw, ph] = padViewBox(raw)
    const topPad = CHILD_TOP_PAD_FRACTION * ph
    const vb: ViewBox = [px, py - topPad, pw, ph + topPad]
    const need = parentId ? this.blockWidthPx(parentId) : 0
    if (need <= 0) return { vb, gutter: 0 }
    const { cw, ch } = this.viewportPx()
    const [x, y, w, h] = vb
    // Height-bound: the scale is fixed by the height, so the px convert straight to units.
    let gutter = (need * h) / ch
    // Width-bound: every unit added shrinks the scale, hence the solve for g.
    if ((w + gutter) * (ch / h) > cw) gutter = need < cw ? (need * w) / (cw - need) : w
    return { vb: [x - gutter, y, w + gutter, h], gutter }
  }

  private buildLocalLayer(parentId: string, asset: DrilldownAsset): Layer {
    const raw = asset.viewBox!
    const render = this.renderBox(raw, parentId)
    const vb = render.vb
    const el = document.createElement("div")
    el.setAttribute("data-drilldown-layer", "local")
    el.setAttribute("data-parent-id", parentId)
    const svg = svgEl("svg", {
      "data-drilldown-local": "",
      viewBox: viewBoxAttr(vb),
      preserveAspectRatio: "xMidYMid meet",
      overflow: "visible",
      role: "group",
      "aria-label": `${this.regions.byId[parentId]?.label ?? parentId} detail map`,
    })
    const shapes = svgEl("g", { "data-drilldown-shapes": "" })
    if (asset.flipY) shapes.setAttribute("transform", flipTransform(raw))
    const parents: SVGPathElement[] = []
    const children: SVGPathElement[] = []
    const decorative: SVGPathElement[] = []
    for (const p of asset.paths) {
      const node = svgEl("path", { d: p.d })
      if (!p.id) {
        node.setAttribute("data-role", "decorative")
        decorative.push(node)
        continue
      }
      node.setAttribute("data-region-id", p.id)
      if (p.layer) node.setAttribute("data-layer", p.layer)
      if (p.inset) node.setAttribute("data-inset", "true")
      if (p.id === parentId || !p.parentId) {
        node.setAttribute("data-role", "parent")
        parents.push(node)
      } else {
        node.setAttribute("data-role", "child")
        node.setAttribute("data-parent-id", p.parentId)
        node.setAttribute("tabindex", "0")
        node.setAttribute("aria-label", this.regions.byId[p.id]?.label ?? p.id)
        children.push(node)
      }
    }
    for (const n of parents) shapes.appendChild(n)
    for (const n of children) shapes.appendChild(n)
    for (const n of decorative) shapes.appendChild(n)
    for (const n of parents) {
      const outline = svgEl("path", {
        d: n.getAttribute("d") ?? "",
        "data-role": "outline",
        "data-outline-for": n.getAttribute("data-region-id") ?? "",
      })
      shapes.appendChild(outline)
    }
    const annotations = svgEl("g", { "data-drilldown-annotations": "" })
    svg.append(shapes, annotations)
    el.appendChild(svg)
    this.opts.layersHost.appendChild(el)
    const layer = this.adopt(el, svg, raw, render, asset.flipY, asset.step ?? 1, parentId)
    this.setLayerState(layer, "hidden")
    this.wire(layer)
    return layer
  }

  private ensureLocalLayer(parentId: string, asset: DrilldownAsset): Layer {
    let layer = this.locals.get(parentId)
    if (!layer) {
      layer = this.buildLocalLayer(parentId, asset)
      this.locals.set(parentId, layer)
    }
    return layer
  }

  private setLayerState(layer: Layer, state: LayerState): void {
    layer.el.setAttribute("data-state", state)
  }

  /** Show/hide a layer with no transition, flushed before the caller drops the morph layer. */
  private handoff(layer: Layer, show: boolean): void {
    layer.el.setAttribute("data-no-transition", "")
    this.setLayerState(layer, show ? "visible" : "hidden")
    void layer.el.offsetWidth
    layer.el.removeAttribute("data-no-transition")
  }

  // ---- interaction ----------------------------------------------------------------------------

  /** Which region a pointer on this path targets in the layer's view, or null if inert. */
  private targetOf(layer: Layer, path: SVGPathElement): string | null {
    const id = path.getAttribute("data-region-id")
    if (!id) return null
    const role = path.getAttribute("data-role")
    if (layer.parentId === null) {
      if (role === "parent") return id
      if (role === "child" && path.getAttribute("data-inset") === "true")
        return path.getAttribute("data-parent-id")
      return null
    }
    return role === "child" ? id : null
  }

  /**
   * Whether this path is part of how the layer draws `regionId`, which is a different question
   * on each map. On the overview an inset stands in for its parent (Alaska for the 9th) and is
   * painted with it; on the circuit's own map it is a district in its own right.
   */
  private covers(layer: Layer, path: SVGPathElement, regionId: string): boolean {
    if (path.getAttribute("data-region-id") === regionId) return true
    return (
      layer.parentId === null &&
      path.getAttribute("data-inset") === "true" &&
      path.getAttribute("data-parent-id") === regionId &&
      path.getAttribute("data-role") === "child"
    )
  }

  /**
   * A parent's outline is mainland-only, so its hover mark adds every inset that points at it
   * — split per subpath, not per shape. The 2px stroke does not scale, and on five pixels of
   * Virgin Islands it closes over the island and reads as a blot, so those take a fill instead.
   */
  private overlayPathsFor(layer: Layer, regionId: string): { outline: string; tiny: string } {
    const scale = this.fitScale(this.cameraBox(layer))
    const outline: string[] = []
    const tiny: string[] = []
    for (const p of layer.shapes.querySelectorAll<SVGPathElement>(
      `path[data-region-id][data-role]:not([data-role="outline"])`,
    )) {
      if (!this.covers(layer, p, regionId)) continue
      const d = p.getAttribute("d") ?? ""
      const subs = parsePathAbs(d)
      // The contract says absolute M/L; a shape that somehow is not gets outlined whole.
      if (!subs) {
        outline.push(d)
        continue
      }
      // A shape nudged with the layout tools carries its move as a transform, not in its
      // coordinates — which is what the mark is built from.
      const nudged = this.editor?.nudgeOf(layer, p.getAttribute("data-region-id") ?? "")
      if (nudged) {
        for (const sub of subs) {
          for (let i = 0; i < sub.length; i += 2) {
            sub[i] = sub[i]! + nudged[0]
            sub[i + 1] = sub[i + 1]! + nudged[1]
          }
        }
      }
      const marks = partitionMarks(subs, scale)
      for (const sub of marks.outline) outline.push(serializePath([sub]))
      for (const sub of marks.tiny) tiny.push(serializePath([sub]))
    }
    return { outline: outline.join(" "), tiny: tiny.join(" ") }
  }

  /**
   * Ends a hover outright — a drill transition's own reset, not a pointer leaving. Clears
   * `hover.current` itself, not only the pending timer and the tooltip callback, or
   * `setSelected`'s `highlightBlocks` call right after would read the region just left behind
   * and light the hover glow on whatever block shares its id in the map just arrived at (the
   * parent's own gutter block, on every drill-in). Called before `setSelected`, so that read
   * sees the reset.
   */
  private clearHover(): void {
    this.hover.reset()
    this.opts.callbacks.onHover(null, null)
  }

  /** Draw a hover the delay has let through: `hover.current` already names it. */
  private drawHover(layer: Layer, regionId: string | null, point: Point | null): void {
    if (regionId) {
      const marks = this.overlayPathsFor(layer, regionId)
      layer.overlay.setAttribute("d", marks.outline)
      layer.overlayTiny.setAttribute("d", marks.tiny)
      layer.overlay.setAttribute("data-visible", "")
      layer.overlayTiny.setAttribute("data-visible", "")
    } else {
      layer.overlay.removeAttribute("data-visible")
      layer.overlayTiny.removeAttribute("data-visible")
    }
    this.highlightBlocks(layer)
    this.opts.callbacks.onHover(regionId, point)
  }

  private wire(layer: Layer): void {
    const stop = wireInput(layer.svg, {
      regionOf: (path) => this.targetOf(layer, path),
      hovered: () => this.hover.current,
      requestHover: (id, point) => this.hover.request(layer, id, point),
      showHover: (id, point) => this.hover.show(layer, id, point),
      movePointer: (point) => {
        this.hover.movePointer(point)
        if (this.hover.current) this.opts.callbacks.onHover(this.hover.current, point)
      },
      endHover: () => this.hover.end(layer),
      select: (id, via) => this.opts.callbacks.onSelect(id, via),
      editing: () => this.editor !== null,
      editPress: (e) => this.editor?.press(layer, e),
      zoom: () => this.zoom,
      zoomMax: () => ZOOM_MAX,
      zoomBy: (factor, about) => this.zoomBy(factor, about),
      viewportHeight: () => this.viewportPx().ch,
      beginPan: () => {
        const from = this.camera
        if (!from) return null
        this.cancelCameraFlight()
        this.hover.end(layer)
        this.opts.viewport.setAttribute("data-panning", "")
        return (dx, dy) => {
          const scale = this.fitScale(this.cameraBox(layer))
          this.setCamera(panCamera(from, -dx, -dy, scale))
        }
      },
      endPan: () => this.opts.viewport.removeAttribute("data-panning"),
    })
    this.disposers.push(stop)
  }

  // ---- seat blocks ----------------------------------------------------------------------------

  /**
   * Rendered width of a layer in CSS px, derived from the viewport (an idle layer is
   * display:none and measures 0). Reproduces the letterbox `max-width/max-height: 100%` produce.
   */
  private renderedWidth(layer: Layer): number {
    const [, , vw, vh] = this.cameraBox(layer)
    const cw = this.opts.viewport.clientWidth
    const ch = this.opts.viewport.clientHeight
    if (!(cw > 0 && ch > 0 && vw > 0 && vh > 0)) return NOMINAL_MAP_PX
    return vw * Math.min(cw / vw, ch / vh)
  }

  private shapeAnchor(layer: Layer, regionId: string): [number, number] | null {
    const path =
      layer.shapes.querySelector<SVGPathElement>(
        `path[data-region-id="${cssEscape(regionId)}"][data-role="parent"]:not([data-inset])`,
      ) ??
      layer.shapes.querySelector<SVGPathElement>(
        `path[data-region-id="${cssEscape(regionId)}"]:not([data-role="outline"])`,
      )
    return path ? largestSubpathCentre(path.getAttribute("d")) : null
  }

  /**
   * Where a child map draws its own parent: centred in the gutter reserved for it, level with
   * the middle of the map. Its declared anchor is no use here — that one is in the overview's
   * units, and points at the region's place among its siblings on a map this is not.
   */
  private gutterAnchor(layer: Layer, regionId: string): [number, number] | null {
    if (!layer.gutter || regionId !== layer.parentId) return null
    const [x, y, , h] = layer.render
    // drawBlocks reads an anchor as geographic Y and flips it, so hand back the flip's inverse.
    const middle = y + h / 2
    return [x + layer.gutter / 2, layer.flipY ? flipConstant(layer.viewBox) - middle : middle]
  }

  private drawBlocks(layer: Layer, regionIds: string[]): void {
    const seats = this.opts.seats
    const existing = layer.annotations.querySelector("g[data-drilldown-blocks]")
    if (!seats || regionIds.length === 0) {
      existing?.remove()
      return
    }
    // Everything that decides what these blocks look like. Redrawing tears down and rebuilds
    // every square, so doing it when nothing has changed flashes the map's furniture.
    const signature = [
      regionIds.map((id) => `${id}:${this.regions.byId[id]?.facts[seats.totalFact] ?? ""}`).join(),
      Math.round(this.renderedWidth(layer)),
      Math.round(layer.gutter),
      layer.render.join(),
      // The zoom, and deliberately not the pan: dragging the map does not change its size.
      Math.round(this.zoom * 100),
      this.editor?.anchorSignature(layer) ?? "",
    ].join("|")
    if (existing?.getAttribute("data-signature") === signature) {
      // Hover and selection are written onto the blocks that are already there.
      this.highlightBlocks(layer)
      return
    }
    existing?.remove()
    const group = svgEl("g", { "data-drilldown-blocks": "", "data-signature": signature })
    const [, , vw] = this.cameraBox(layer)
    // The gutter only widens the box to the left, so the Y flip is the raw one either way.
    const k = flipConstant(layer.viewBox)
    const rendered = this.renderedWidth(layer)
    // Compactness follows the room the page gives the map, not the rendered width: a tall
    // child map letterboxes narrow on a wide screen and still has room for full-size blocks.
    const compact = (this.opts.viewport.clientWidth || rendered) < COMPACT_MAP_PX
    if (compact) layer.svg.setAttribute("data-drilldown-compact", "")
    else layer.svg.removeAttribute("data-drilldown-compact")
    const ctx = blockContext(seats, { compact, unitsPerPx: vw / rendered, k })
    for (const id of regionIds) {
      const block = this.buildBlock(layer, id, ctx)
      if (block) group.appendChild(block)
    }
    layer.annotations.appendChild(group)
    cutPlinths(group)
    // Only now is a block's real size known, so this is where a cluster places its members.
    // Doing so rebuilds them, which is a new set of plinths to cut.
    if (this.placeClusters(layer, group, regionIds, ctx)) cutPlinths(group)
    this.blocksGen++
    this.highlightBlocks(layer)
  }

  /** One region's seat block, built at whatever `anchorOf` says its place is. */
  private buildBlock(layer: Layer, id: string, ctx: BlockContext): SVGGElement | null {
    const facts = this.regions.byId[id]?.facts
    const anchor = facts ? this.anchorOf(layer, id) : null
    if (!facts || !anchor) return null
    const plinth = !layer.shapes.querySelector(`path[data-region-id="${cssEscape(id)}"]`)
    return buildBlock({ id, facts, anchor, flipY: layer.flipY, plinth }, ctx)
  }

  /**
   * Place each cluster's members against each other, and answer whether anything moved. It
   * runs on blocks already drawn because a block's size is not knowable before then — a plinth
   * is cut to a caption the browser measures. The layout is a function of one position and the
   * measured sizes, never of where the members happen to be sitting, so it is stable.
   */
  private placeClusters(
    layer: Layer,
    group: SVGGElement,
    regionIds: string[],
    ctx: BlockContext,
  ): boolean {
    const clusters = this.opts.seats?.clusters
    if (!clusters?.length) return false
    const drawn = new Set(regionIds)
    const screenY = (at: readonly number[]): number => (layer.flipY ? ctx.k - at[1]! : at[1]!)
    const still = CLUSTER_EPSILON_PX * ctx.unitsPerPx
    let moved = false
    for (const cluster of clusters) {
      const originAt = this.anchorOf(layer, cluster.anchor)
      if (!drawn.has(cluster.anchor) || !originAt) continue
      const members = new Map<string, MeasuredMember>()
      for (const id of cluster.rows.flat()) {
        const el = drawn.has(id) ? blockIn(group, id) : null
        const at = el ? this.anchorOf(layer, id) : null
        if (!el || !at) continue
        const bb = el.getBBox()
        if (!(bb.width > 0 && bb.height > 0)) continue
        members.set(id, {
          box: { id, width: bb.width, height: bb.height },
          offX: bb.x - at[0],
          offY: bb.y - screenY(at),
        })
      }
      const placed = placeCluster(cluster, members, [originAt[0], screenY(originAt)], {
        render: layer.render,
        unitsPerPx: ctx.unitsPerPx,
      })
      for (const [id, [x, y]] of placed) {
        const was = this.anchorOf(layer, id)
        if (!was) continue
        const to: [number, number] = [x, layer.flipY ? ctx.k - y : y]
        if (Math.abs(to[0] - was[0]) < still && Math.abs(to[1] - was[1]) < still) continue
        layer.clusterAnchors.set(id, to)
        const rebuilt = this.buildBlock(layer, id, ctx)
        if (rebuilt) blockIn(group, id)?.replaceWith(rebuilt)
        moved = true
      }
    }
    return moved
  }

  private refreshBlocks(): void {
    if (this.destroyed) return
    // The gutter is sized in rendered px, so a resize re-cuts it before the blocks redraw.
    for (const layer of this.locals.values()) {
      if (!layer.parentId) continue
      const render = this.renderBox(layer.viewBox, layer.parentId)
      if (viewBoxAttr(render.vb) === viewBoxAttr(layer.render)) continue
      layer.render = render.vb
      layer.gutter = render.gutter
      layer.svg.setAttribute("viewBox", viewBoxAttr(this.cameraBox(layer)))
    }
    const ids = new Map<Layer, string[]>()
    for (const layer of this.allLayers()) {
      ids.set(
        layer,
        Array.from(layer.annotations.querySelectorAll("g[data-drilldown-block]")).map(
          (b) => b.getAttribute("data-region-id") ?? "",
        ),
      )
    }
    for (const [layer, list] of ids) if (list.length) this.drawBlocks(layer, list)
    // Nothing else a plan holds is measured in pixels, so a running morph picks the new
    // blocks up rather than the cache being thrown away.
  }

  private highlightBlocks(layer: Layer): void {
    for (const block of layer.annotations.querySelectorAll<SVGGElement>(
      "g[data-drilldown-block]",
    )) {
      const id = block.getAttribute("data-region-id")
      const selected = id !== null && id === this.selected
      const hovered = id !== null && id === this.hover.current
      block.toggleAttribute("data-selected", selected)
      block.toggleAttribute("data-hover", hovered)
      // The gutter's parent block doesn't swell; its stroke still marks it.
      const stuck = id !== null && id === layer.parentId
      this.scaler.animate(block, blockScale(selected, hovered, stuck))
    }
  }

  /** The px-per-unit a viewBox letterboxes to in the current viewport — SVG's own `meet`. */
  private fitScale(vb: readonly number[]): number {
    const { cw, ch } = this.viewportPx()
    return fitScale(vb, cw, ch)
  }
}
