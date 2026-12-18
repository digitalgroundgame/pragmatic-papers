import type { Subpath } from "./morph"

/**
 * Hover forgiveness. Regions share their borders, so a pointer resting on a seam crosses
 * between two of them several times a second and everything it lights strobes. A *change* of
 * target has to hold for a moment; the first region of a sweep still lights up instantly.
 */
export const HOVER_SWITCH_MS = 80
/** Losing the target gets longer: the hairline between two regions reads as background. */
export const HOVER_CLEAR_MS = 160
/**
 * A part smaller than this on screen, in CSS px, is marked as a dot rather than outlined: an
 * outline would swallow it whole.
 */
export const OUTLINE_MIN_PX = 12

export interface Point {
  x: number
  y: number
}

/**
 * Which region the pointer means, with the forgiveness delay in front of every change.
 * `T` is where the change lands (the layer the pointer was on when it asked); `apply` draws it
 * and runs once `current` already names the new region.
 */
export class HoverIntent<T> {
  /** The region highlighted now, or null. */
  current: string | null = null
  private pending: {
    id: string | null
    point: Point | null
    timer: ReturnType<typeof setTimeout>
  } | null = null
  private disposed = false

  constructor(
    private readonly apply: (target: T, id: string | null, point: Point | null) => void,
  ) {}

  /**
   * Route a pointer's idea of the target through the delay. Landing back on the region already
   * highlighted cancels a pending change outright.
   */
  request(target: T, id: string | null, point: Point | null): void {
    if (id === this.current) return this.cancel()
    // Nothing is highlighted yet, so there is no flicker to forgive: light up at once.
    if (id !== null && this.current === null) return this.show(target, id, point)
    if (this.pending?.id === id) {
      // Same pending target, fresher cursor: let the timer run out rather than restarting it.
      this.pending.point = point
      return
    }
    this.cancel()
    const timer = setTimeout(
      () => {
        const pending = this.pending
        this.pending = null
        if (this.disposed || !pending) return
        this.show(target, pending.id, pending.point)
      },
      id === null ? HOVER_CLEAR_MS : HOVER_SWITCH_MS,
    )
    this.pending = { id, point, timer }
  }

  /** Highlight a region (or none) now, past the delay. */
  show(target: T, id: string | null, point: Point | null): void {
    this.cancel()
    this.current = id
    this.apply(target, id, point)
  }

  /** The pointer moved: a change waiting to land should land under it, not where it was. */
  movePointer(point: Point): void {
    if (this.pending?.id) this.pending.point = point
  }

  /** Something unambiguous ended the hover (the pointer left, focus went): no grace period. */
  end(target: T): void {
    this.cancel()
    if (this.current) this.show(target, null, null)
  }

  /** Forget the hover without drawing anything, for a caller that redraws the map itself. */
  reset(): void {
    this.cancel()
    this.current = null
  }

  cancel(): void {
    if (!this.pending) return
    clearTimeout(this.pending.timer)
    this.pending = null
  }

  dispose(): void {
    this.disposed = true
    this.cancel()
  }
}

/**
 * Split a shape's parts into those big enough to outline and those so small on screen, at
 * `scale` CSS px per unit, that they get a dot instead.
 */
export function partitionMarks(
  subs: readonly Subpath[],
  scale: number,
  minPx: number = OUTLINE_MIN_PX,
): { outline: Subpath[]; tiny: Subpath[] } {
  const outline: Subpath[] = []
  const tiny: Subpath[] = []
  for (const sub of subs) {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let i = 0; i < sub.length; i += 2) {
      const x = sub[i]!
      const y = sub[i + 1]!
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    const px = Math.max(x1 - x0, y1 - y0) * scale
    ;(px < minPx ? tiny : outline).push(sub)
  }
  return { outline, tiny }
}
