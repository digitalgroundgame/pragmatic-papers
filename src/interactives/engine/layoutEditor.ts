/**
 * The map's layout tools: drag a seat block or a region's shapes, and read off the numbers
 * `anchors.json` and `offsets.json` want. Only `?debug=layout` loads this module, so readers
 * never download it; `useLayoutEditor` imports it and hands it to the stage.
 */
import { clusterOf, dragTarget } from "./cluster"
import { cssEscape, nowMs } from "./dom"
import type { StageCallbacks } from "./stage"
import type { SeatCluster } from "./types"

/**
 * How long a second press still counts as a double press. Counted from the pointer rather
 * than heard as `dblclick`: the drag has to preventDefault the pointerdown, and that takes the
 * compatibility mouse events — `dblclick` among them — with it.
 */
const DOUBLE_PRESS_MS = 350

type Point = [number, number]

/** What the editor reads from a map layer. */
export interface EditorLayer {
  readonly svg: SVGSVGElement
  readonly shapes: SVGGElement
  readonly annotations: SVGGElement
  readonly flipY: boolean
  /** Overview: null. Child view: the drilled parent. */
  readonly parentId: string | null
}

/** What the stage lends the editor. */
export interface EditorHost<L extends EditorLayer> {
  layers(): L[]
  /** Where a block is drawn now, whatever decided it. */
  anchorOf(layer: L, regionId: string): Point | null
  /** Whether a block sits in a child map's gutter, placed from the map's box, not a file. */
  inGutter(layer: L, regionId: string): boolean
  /** Px per map unit on this layer, at the camera's current zoom. */
  scaleOf(layer: L): number
  clusters(): readonly SeatCluster[] | undefined
  refreshBlocks(): void
  /** Put the hover and selection marks back over the shapes after they moved. */
  refreshMarks(layer: L): void
  readonly callbacks: Pick<StageCallbacks, "onAnchorMoved" | "onRegionMoved" | "onLayoutReset">
}

/** The map a drag happened on, as the dumps name it. */
const layerKey = (layer: EditorLayer): string => layer.parentId ?? "overview"

function movedJSON(from: Map<string, Map<string, Point>>): string {
  const out: Record<string, Record<string, Point>> = {}
  for (const [layer, entries] of [...from].sort(([a], [b]) => a.localeCompare(b))) {
    if (entries.size === 0) continue
    const group: Record<string, Point> = {}
    for (const [id, at] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
      group[id] = [Math.round(at[0]), Math.round(at[1])]
    }
    out[layer] = group
  }
  return JSON.stringify(out, null, 2)
}

export class LayoutEditor<L extends EditorLayer> {
  /**
   * Moved by hand this session, keyed by the layer the drag happened on and then the region.
   * The layer is half the answer: the Ninth's block has one place on the national map and
   * another in the gutter of its own.
   */
  private readonly anchors = new Map<string, Map<string, Point>>()
  /** Shapes nudged this session, keyed the same way. */
  private readonly offsets = new Map<string, Map<string, Point>>()
  /** The last thing pressed, so a second press on it can mean "put it back". */
  private lastTap: { key: string; at: number } | null = null

  constructor(private readonly host: EditorHost<L>) {}

  /** Where this session dragged a block to, if it did. */
  movedAnchor(layer: L, regionId: string): Point | null {
    return this.anchors.get(layerKey(layer))?.get(regionId) ?? null
  }

  /** How far this session nudged a region's shapes, if it did. */
  nudgeOf(layer: L, regionId: string): Point | null {
    return this.offsets.get(layerKey(layer))?.get(regionId) ?? null
  }

  /** The drags that decide a layer's blocks, so a redraw notices one. */
  anchorSignature(layer: L): string {
    return [...(this.anchors.get(layerKey(layer)) ?? [])]
      .map(([id, at]) => `${id}@${Math.round(at[0])},${Math.round(at[1])}`)
      .join()
  }

  /**
   * Every anchor moved this session, grouped by the map it was moved on — which is also the
   * units, and is what stops a number measured on one map being pasted in as the other.
   * `anchors.json` itself is flat: a region's block is drawn on exactly one map.
   */
  anchorsJSON(): string {
    return movedJSON(this.anchors)
  }

  /**
   * Every shape nudged this session, grouped by the map it was nudged on. Only the overview's
   * group belongs in `offsets.json`, which the loader applies to the national geometry.
   */
  offsetsJSON(): string {
    return movedJSON(this.offsets)
  }

  /** Forget every drag and put the shapes back. Blocks follow on their next redraw. */
  dispose(): void {
    this.anchors.clear()
    for (const id of [...this.offsets.values()].flatMap((m) => [...m.keys()]))
      this.shapesOf(id).forEach((p) => p.removeAttribute("transform"))
    this.offsets.clear()
  }

  /** A press on the map while editing: a block if it landed on one, else a region's shapes. */
  press(layer: L, e: PointerEvent): void {
    const block =
      e.target instanceof Element ? e.target.closest<SVGGElement>("g[data-drilldown-block]") : null
    if (block) this.dragBlock(layer, block, e)
    else this.dragRegion(layer, e)
  }

  private remember(into: Map<string, Map<string, Point>>, layer: L, id: string, at: Point): void {
    const key = layerKey(layer)
    const group = into.get(key) ?? new Map<string, Point>()
    group.set(id, at)
    into.set(key, group)
  }

  /**
   * Whether this press is a second one on the same thing, and therefore means "put it back".
   * Records the press either way, so the next one can ask the same question.
   */
  private isDoublePress(layer: L, id: string): boolean {
    const key = `${layerKey(layer)}:${id}`
    const at = nowMs()
    const again = this.lastTap?.key === key && at - this.lastTap.at < DOUBLE_PRESS_MS
    this.lastTap = again ? null : { key, at }
    return again
  }

  /** Every shape a layer draws for a region, its outline clone included. */
  private shapesOf(regionId: string): SVGPathElement[] {
    const sel = cssEscape(regionId)
    return this.host
      .layers()
      .flatMap((layer) => [
        ...layer.shapes.querySelectorAll<SVGPathElement>(
          `path[data-region-id="${sel}"], path[data-outline-for="${sel}"]`,
        ),
      ])
  }

  /**
   * The regions drawn at exactly this outline — usually one, occasionally two, since the
   * D.C. Circuit's only district is the circuit and the export emits that shape at both
   * levels. By geometry and not by parentage: the Ninth's mainland and Alaska must not move
   * together, since where the insets sit is the placement being decided.
   */
  private coincidentIds(layer: L, d: string | null): string[] {
    const ids = new Set<string>()
    if (!d) return []
    for (const p of layer.shapes.querySelectorAll<SVGPathElement>("path[data-region-id]")) {
      const id = p.getAttribute("data-region-id")
      if (id && p.getAttribute("d") === d) ids.add(id)
    }
    return [...ids]
  }

  /** Forget what was dragged, for every piece drawn at one spot, and put them back. */
  private reset(layer: L, ids: string[], kind: "anchor" | "region"): void {
    const key = layerKey(layer)
    for (const id of ids) {
      if (kind === "anchor") this.anchors.get(key)?.delete(id)
      else {
        this.offsets.get(key)?.delete(id)
        this.shapesOf(id).forEach((p) => p.removeAttribute("transform"))
        this.host.refreshMarks(layer)
      }
      this.host.callbacks.onLayoutReset?.(id, { layer: key, writable: true })
    }
    if (kind === "anchor") this.host.refreshBlocks()
  }

  /** Follow the pointer until it is released, on the layer's own element. */
  private follow(
    layer: L,
    e: PointerEvent,
    move: (ev: PointerEvent) => void,
    up: (ev: PointerEvent) => void,
  ): void {
    const svg = layer.svg
    const end = (ev: PointerEvent): void => {
      svg.removeEventListener("pointermove", move)
      svg.removeEventListener("pointerup", end)
      svg.removeEventListener("pointercancel", end)
      up(ev)
    }
    svg.setPointerCapture(e.pointerId)
    svg.addEventListener("pointermove", move)
    svg.addEventListener("pointerup", end)
    svg.addEventListener("pointercancel", end)
  }

  /**
   * Dragging a block. The map's own hover and click run on the same element, so this claims
   * the pointer outright: capture, stop the event, and put the anchor back where the pointer
   * says once it is released.
   */
  private dragBlock(layer: L, block: SVGGElement, e: PointerEvent): void {
    const pressed = block.getAttribute("data-region-id")
    if (!pressed) return
    // A cluster is spaced in px and hung from one member, so the group travels and the
    // number that comes out is the anchor member's.
    const clusters = this.host.clusters()
    const id = dragTarget(clusters, pressed)
    const from = this.host.anchorOf(layer, id)
    if (!from) return
    e.preventDefault()
    e.stopPropagation()
    if (this.isDoublePress(layer, pressed)) return void this.reset(layer, [id], "anchor")
    const moving = clusterOf(clusters, pressed)
      ? [...layer.annotations.querySelectorAll<SVGGElement>("g[data-drilldown-block]")].filter(
          (g) => dragTarget(clusters, g.getAttribute("data-region-id") ?? "") === id,
        )
      : [block]
    const scale = this.host.scaleOf(layer)
    const startX = e.clientX
    const startY = e.clientY
    // A block is placed in geographic Y on a flipped layer, so what the pointer does
    // downwards is the opposite of what the number does.
    const flip = layer.flipY ? -1 : 1
    this.follow(
      layer,
      e,
      (ev) => {
        const dx = (ev.clientX - startX) / scale
        const dy = (ev.clientY - startY) / scale
        for (const g of moving) g.setAttribute("transform", `translate(${dx} ${dy})`)
      },
      (ev) => {
        for (const g of moving) g.removeAttribute("transform")
        const at: Point = [
          from[0] + (ev.clientX - startX) / scale,
          from[1] + ((ev.clientY - startY) / scale) * flip,
        ]
        // Read before remembering, or the check sees the drag it is being asked about.
        const gutter = this.host.inGutter(layer, id)
        this.remember(this.anchors, layer, id, at)
        this.host.callbacks.onAnchorMoved?.(id, [Math.round(at[0]), Math.round(at[1])], {
          layer: layerKey(layer),
          // A circuit's block on its own map sits in the gutter, placed from the map's box.
          // Dragging it moves it for the session; `anchors.json` has no say over it.
          writable: !gutter,
        })
        this.host.refreshBlocks()
      },
    )
  }

  /**
   * Dragging a region's shapes: nudge one, and the offset it takes is printed for
   * `geometry/offsets.json`, which the loader applies over the export. The whole region
   * moves, outline clone and all.
   */
  private dragRegion(layer: L, e: PointerEvent): void {
    const path =
      e.target instanceof Element ? e.target.closest<SVGPathElement>("path[data-region-id]") : null
    const id = path?.getAttribute("data-region-id")
    if (!path || !id) return
    e.preventDefault()
    e.stopPropagation()
    // Everything drawn at this outline, not merely the path under the pointer.
    const ids = this.coincidentIds(layer, path.getAttribute("d"))
    if (this.isDoublePress(layer, id)) return void this.reset(layer, ids, "region")
    const shapes = ids.flatMap((each) => this.shapesOf(each))
    const scale = this.host.scaleOf(layer)
    // A file's coordinates are unflipped; the group they are drawn in carries the flip.
    const flip = layer.flipY ? -1 : 1
    const startX = e.clientX
    const startY = e.clientY
    const had = this.nudgeOf(layer, id) ?? [0, 0]
    // The transform goes on a path *inside* the flipped group, so the file's own units are
    // already the right ones to move it by — flipping again sends the shape the wrong way.
    const offsetAt = (ev: PointerEvent): Point => [
      had[0] + (ev.clientX - startX) / scale,
      had[1] + ((ev.clientY - startY) / scale) * flip,
    ]
    const move = (ev: PointerEvent): void => {
      const [x, y] = offsetAt(ev)
      shapes.forEach((p) => p.setAttribute("transform", `translate(${x} ${y})`))
      for (const each of ids) this.remember(this.offsets, layer, each, [x, y])
      this.host.refreshMarks(layer)
    }
    this.follow(layer, e, move, (ev) => {
      const by = offsetAt(ev)
      move(ev)
      // One line per region: two stacked shapes are still two paths in the file.
      for (const each of ids) {
        this.remember(this.offsets, layer, each, by)
        this.host.callbacks.onRegionMoved?.(each, [Math.round(by[0]), Math.round(by[1])], {
          layer: layerKey(layer),
          // `offsets.json` is applied to the national geometry, so that is the only map a
          // nudge can be written down for.
          writable: layer.parentId === null,
        })
      }
    })
  }
}
