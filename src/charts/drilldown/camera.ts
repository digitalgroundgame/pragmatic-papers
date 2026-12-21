import type { ViewBox } from "./types"

/**
 * Where the reader has moved the map to: `k` is how far in, where 1 is the whole map, and
 * `cx`/`cy` are what sits under the middle of the frame, in the current layer's drawn units.
 */
export interface Camera {
  k: number
  cx: number
  cy: number
}

/**
 * How far in the camera can be pushed, where 1 is the whole map. The geometry snapshot reads it
 * too: it sets how coarse a map's coordinates may be (`geometryStep`).
 */
export const ZOOM_MAX = 6

/**
 * How much zoom a pixel of wheel travel is worth, applied as a ratio so a trackpad's stream of
 * small deltas and a mouse's ~100 px notch both feel like the same gesture. A notch is ~1.16x,
 * so three of them are about one press of the button.
 */
const WHEEL_ZOOM_RATE = 0.0015

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi)

/**
 * Where the camera may point, given how far in it is and what it is looking at.
 *
 * Both `k` and the middle are held inside the box: pushed past an edge there is nothing to see,
 * and a middle the frame cannot hold is a number the reader's next drag would have to spend
 * itself undoing before the map moved at all.
 */
export function holdCamera(cam: Camera, box: ViewBox, maxZoom: number): Camera {
  const [x, y, w, h] = box
  const k = clamp(cam.k, 1, maxZoom)
  const vw = w / k
  const vh = h / k
  return {
    k,
    cx: clamp(cam.cx, x + vw / 2, x + w - vw / 2),
    cy: clamp(cam.cy, y + vh / 2, y + h - vh / 2),
  }
}

/** The box a camera puts on the element: the map's own, cut down and moved to where it points. */
export function cameraViewBox(cam: Camera, box: ViewBox): ViewBox {
  const [, , w, h] = box
  if (cam.k <= 1) return box
  const vw = w / cam.k
  const vh = h / cam.k
  return [cam.cx - vw / 2, cam.cy - vh / 2, vw, vh]
}

/** The camera that shows the whole box. */
export function wholeCamera([x, y, w, h]: ViewBox): Camera {
  return { k: 1, cx: x + w / 2, cy: y + h / 2 }
}

/** The camera `u` of the way from one to another. */
export function lerpCamera(from: Camera, to: Camera, u: number): Camera {
  return {
    k: from.k + (to.k - from.k) * u,
    cx: from.cx + (to.cx - from.cx) * u,
    cy: from.cy + (to.cy - from.cy) * u,
  }
}

/** CSS px per drawn unit when a box is letterboxed into a frame of `cw` × `ch` px. */
export function fitScale(box: readonly number[], cw: number, ch: number): number {
  const [, , w = 0, h = 0] = box
  return w > 0 && h > 0 ? Math.min(cw / w, ch / h) : 1
}

/** The camera moved by a distance on screen, at `scale` CSS px per drawn unit. */
export function panCamera(cam: Camera, dxPx: number, dyPx: number, scale: number): Camera {
  return { k: cam.k, cx: cam.cx + dxPx / scale, cy: cam.cy + dyPx / scale }
}

/**
 * The camera at zoom `k`, stepping from the box now on screen. With a point, that point keeps
 * its place in the frame; without one, the middle of the frame stays the middle.
 */
export function zoomCameraAbout(
  onScreen: ViewBox,
  whole: ViewBox,
  k: number,
  at: readonly [number, number] | null,
): Camera {
  const [bx, by, bw, bh] = onScreen
  if (!at) return { k, cx: bx + bw / 2, cy: by + bh / 2 }
  // The fraction of the frame the point sits at now is the fraction it keeps.
  const fx = (at[0] - bx) / bw
  const fy = (at[1] - by) / bh
  const [, , w, h] = whole
  return { k, cx: at[0] + (0.5 - fx) * (w / k), cy: at[1] + (0.5 - fy) * (h / k) }
}

/**
 * A client point in a box's drawn units, given the element's client rect: the element is the
 * viewport, and the box letterboxes inside it. Null when the element has no size.
 */
export function clientToBox(
  rect: { left: number; top: number; width: number; height: number },
  box: ViewBox,
  at: { x: number; y: number },
): [number, number] | null {
  if (!(rect.width > 0 && rect.height > 0)) return null
  const scale = Math.min(rect.width / box[2], rect.height / box[3])
  const left = rect.left + (rect.width - box[2] * scale) / 2
  const top = rect.top + (rect.height - box[3] * scale) / 2
  return [box[0] + (at.x - left) / scale, box[1] + (at.y - top) / scale]
}

/**
 * The middle of what a set of boxes covers, skipping any without size. Four numbers and not a
 * `DOMRect`: not every engine fills in `right`/`bottom`, and a union of those came out `NaN`.
 */
export function boxesCentre(
  boxes: Iterable<{ x: number; y: number; width: number; height: number } | null | undefined>,
): [number, number] | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const bb of boxes) {
    if (!bb || !(bb.width > 0 && bb.height > 0)) continue
    x0 = Math.min(x0, bb.x)
    y0 = Math.min(y0, bb.y)
    x1 = Math.max(x1, bb.x + bb.width)
    y1 = Math.max(y1, bb.y + bb.height)
  }
  return Number.isFinite(x0) ? [(x0 + x1) / 2, (y0 + y1) / 2] : null
}

/**
 * The zoom factor one wheel event asks for. `deltaMode` 1 is lines (about 16 px each) and 2 is
 * pages (one viewport tall each); 0 is already px.
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number, viewportHeight: number): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * viewportHeight : deltaY
  return Math.exp(-px * WHEEL_ZOOM_RATE)
}
