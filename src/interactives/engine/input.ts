import { wheelZoomFactor } from "./camera"
import type { Point } from "./hover"

/** Pointer travel, in CSS px, that makes a press a drag of the map rather than a choice on it. */
export const PAN_SLOP = 4

/** What a layer's input asks of the stage. Everything here is about the one layer it wires. */
export interface InputHost {
  /** The region a path on this layer answers for, or null. */
  regionOf(path: SVGPathElement): string | null
  /** The region highlighted now. */
  hovered(): string | null
  /** The pointer is over a region (or none): goes through the hover delay. */
  requestHover(id: string | null, point: Point | null): void
  /** Highlight a region now, as focus does. */
  showHover(id: string, point: Point): void
  /** The pointer moved, whether or not the target changed. */
  movePointer(point: Point): void
  /** The hover ended outright. */
  endHover(): void
  select(id: string, via: "pointer" | "keyboard"): void
  /** While an editor is moving the furniture, every press is theirs. */
  editing(): boolean
  /** A press while editing. */
  editPress(e: PointerEvent): void
  zoom(): number
  zoomMax(): number
  zoomBy(factor: number, about: Point): void
  viewportHeight(): number
  /**
   * A drag of the map has started. Returns where to send each move, in CSS px from the press,
   * or null when there is nowhere to drag (the whole map is on screen).
   */
  beginPan(): ((dxPx: number, dyPx: number) => void) | null
  endPan(): void
}

const pathFrom = (t: EventTarget | null): SVGPathElement | null =>
  t instanceof Element ? t.closest<SVGPathElement>("path[data-region-id]") : null
const blockFrom = (t: EventTarget | null): SVGGElement | null =>
  t instanceof Element ? t.closest<SVGGElement>("g[data-drilldown-block]") : null

/**
 * Listen to a layer's svg for everything a reader does to the map: hover, click, Enter or
 * Space, focus, wheel and drag. Returns the function that stops listening.
 */
export function wireInput(svg: SVGSVGElement, host: InputHost): () => void {
  /** Set for the instant between a pan ending and the click it would otherwise have been. */
  let suppressClick = false

  const targetFrom = (t: EventTarget | null): string | null => {
    const block = blockFrom(t)
    if (block) return block.getAttribute("data-region-id")
    const path = pathFrom(t)
    return path ? host.regionOf(path) : null
  }

  const onOver = (e: PointerEvent): void => {
    const id = targetFrom(e.target)
    if (id || host.hovered()) host.requestHover(id, id ? { x: e.clientX, y: e.clientY } : null)
  }
  const onMove = (e: PointerEvent): void => host.movePointer({ x: e.clientX, y: e.clientY })
  // The pointer has left the map altogether: unambiguous, so no grace period.
  const onLeave = (): void => host.endHover()
  const onClick = (e: MouseEvent): void => {
    if (suppressClick) return
    const id = targetFrom(e.target)
    // A keyboard "click" on a focused path arrives here too, with detail 0.
    if (id) host.select(id, e.detail === 0 ? "keyboard" : "pointer")
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Enter" && e.key !== " ") return
    const id = targetFrom(e.target)
    if (!id) return
    e.preventDefault()
    host.select(id, "keyboard")
  }
  const onFocus = (e: FocusEvent): void => {
    const path = pathFrom(e.target)
    const id = path ? host.regionOf(path) : null
    if (!id || !path || host.hovered() === id) return
    const r = path.getBoundingClientRect()
    host.showHover(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }
  const onBlur = (): void => host.endHover()

  /**
   * Dragging the map itself, once there is more of it than the frame holds. The same press
   * chooses a region, so the two are told apart by how far the pointer travels; past the slop
   * it is a pan, and the click it would have been is dropped.
   */
  const onPanDown = (e: PointerEvent): void => {
    if (e.button !== 0 || host.zoom() <= 1) return
    const startX = e.clientX
    const startY = e.clientY
    let panTo: ((dx: number, dy: number) => void) | null = null
    let panning = false
    const move = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX
      const dy = ev.clientY - startY
      if (!panning && Math.hypot(dx, dy) < PAN_SLOP) return
      if (!panning) {
        panTo = host.beginPan()
        if (!panTo) return
        panning = true
      }
      panTo?.(dx, dy)
    }
    const up = (): void => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      if (!panning) return
      host.endPan()
      // The click is dispatched straight after this, so the flag has to outlive the gesture
      // by exactly one turn of the event loop and no longer.
      suppressClick = true
      setTimeout(() => (suppressClick = false), 0)
    }
    // On the window rather than captured on the map: a capture retargets the click that
    // follows to whatever holds it, which stops a press choosing the region under it.
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
  }
  const onDown = (e: PointerEvent): void => (host.editing() ? host.editPress(e) : onPanDown(e))

  /**
   * The wheel zooms about the pointer, which is what a reader expects of a map.
   *
   * A gesture that cannot change anything is handed back to the page (scrolling out at the
   * whole map, or in at the limit), so a reader passing the map on their way down the page is
   * never held by it. `ctrl`/`⌘` is the trackpad's pinch and the browser's own page zoom, so
   * it is always taken: over a map, pinching means the map.
   */
  const onWheel = (e: WheelEvent): void => {
    if (host.editing() || e.deltaY === 0) return
    const pinch = e.ctrlKey || e.metaKey
    const inward = e.deltaY < 0
    const zoom = host.zoom()
    if (!pinch && ((inward && zoom >= host.zoomMax()) || (!inward && zoom <= 1))) return
    e.preventDefault()
    host.zoomBy(wheelZoomFactor(e.deltaY, e.deltaMode, host.viewportHeight()), {
      x: e.clientX,
      y: e.clientY,
    })
  }

  const listeners: [string, EventListener, AddEventListenerOptions?][] = [
    ["pointerdown", onDown as EventListener],
    // Not passive: the whole point is to keep the page from scrolling under the gesture.
    ["wheel", onWheel as EventListener, { passive: false }],
    ["pointerover", onOver as EventListener],
    ["pointermove", onMove as EventListener],
    ["pointerleave", onLeave],
    ["click", onClick as EventListener],
    ["keydown", onKey as EventListener],
    ["focusin", onFocus as EventListener],
    ["focusout", onBlur],
  ]
  for (const [type, fn, opts] of listeners) svg.addEventListener(type, fn, opts)
  return () => {
    for (const [type, fn] of listeners) svg.removeEventListener(type, fn)
  }
}
