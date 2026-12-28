/**
 * Seat blocks: the grid of squares drawn over a region, one a seat, coloured by group.
 *
 * The square edge is constant in CSS px across views: the projections differ ~4x in scale,
 * so a map-unit size would swamp a child view. Everything here builds or measures SVG and
 * takes what it needs as arguments; where a block goes is the stage's to decide.
 */
import { caf, cssEscape, nowMs, raf, reducedMotion, svgEl } from "./dom"
import type { FactMap, SeatBlockConfig } from "./types"

/** Rows in a seat block. Four rather than five keeps a bench of 29 from reading as a sliver. */
export const BLOCK_ROWS = 4
export const BLOCK_PX = 6.5
export const BLOCK_PX_COMPACT = 4.5
const BLOCK_GAP = 0.3
/** Below this width blocks shrink and drop their labels; the R/D balance still reads. */
export const COMPACT_MAP_PX = 560
const LABEL_EM = 10
const ONE_NUDGE_EM = 1.4
const VACANCY_INSET_PX = 0.55
/**
 * Hover/selected enlargement, written as per-frame inline transforms and deliberately not a
 * CSS transition: a transform transition on an SVG rect cannot run on the compositor, and
 * Chrome's promotion attempt re-rendered hairline strokes map-wide for the 90 ms window.
 */
export const BLOCK_SCALE_HOVER = 1.17
export const BLOCK_SCALE_SELECTED = 1.24
const BLOCK_SCALE_MS = 90

/** What every block in one drawing shares: its scale, and the fields the size is read from. */
export interface BlockContext {
  seats: SeatBlockConfig
  compact: boolean
  /** Square edge, in map units. */
  e: number
  pitch: number
  unitsPerPx: number
  /** The Y flip's constant, so an anchor in geographic Y can be put on the screen. */
  k: number
}

export function blockContext(
  seats: SeatBlockConfig,
  { compact, unitsPerPx, k }: { compact: boolean; unitsPerPx: number; k: number },
): BlockContext {
  const e = (compact ? BLOCK_PX_COMPACT : BLOCK_PX) * unitsPerPx
  return { seats, compact, e, pitch: e * (1 + BLOCK_GAP), unitsPerPx, k }
}

/** Seats a region's block holds, or 0 when its total is missing or not a positive number. */
export function seatTotal(seats: SeatBlockConfig, facts: FactMap | undefined): number {
  const total = Number(facts?.[seats.totalFact])
  return Number.isFinite(total) && total > 0 ? total : 0
}

/** Rendered px a block takes across, label included, before any margin. */
export function blockWidthPx(
  seats: SeatBlockConfig,
  facts: FactMap | undefined,
  compact: boolean,
): number {
  const total = seatTotal(seats, facts)
  if (!total) return 0
  const e = compact ? BLOCK_PX_COMPACT : BLOCK_PX
  const pitch = e * (1 + BLOCK_GAP)
  const cols = Math.ceil(total / BLOCK_ROWS)
  const label = !compact && seats.labelFact ? e * 3.2 : 0
  return Math.max(cols * pitch - (pitch - e), label)
}

export interface BlockInput {
  id: string
  facts: FactMap
  /** Where the block is centred, in geographic Y when `flipY` is set. */
  anchor: readonly [number, number]
  flipY: boolean
  /** A region with no shape on this map gets a plinth, so its block isn't floating in the sea. */
  plinth: boolean
}

/**
 * One region's seat block. Everything its size depends on is in `ctx`, so one block can be
 * rebuilt on its own — which is how a cluster places its members once it has measured them.
 */
export function buildBlock(
  { id, facts, anchor, flipY, plinth }: BlockInput,
  ctx: BlockContext,
): SVGGElement | null {
  const { seats, compact, e, pitch, unitsPerPx, k } = ctx
  const total = seatTotal(seats, facts)
  if (!total) return null
  const squares: { color: string | null }[] = []
  for (const g of seats.groups) {
    const n = Number(facts[g.fact])
    for (let i = 0; i < (Number.isFinite(n) ? n : 0); i++) squares.push({ color: g.color })
  }
  // Size to whichever is larger so no member is ever dropped from the block.
  while (squares.length < total) squares.push({ color: null })
  const cols = Math.ceil(squares.length / BLOCK_ROWS)
  const wide = cols * pitch - (pitch - e)
  const tall = Math.min(squares.length, BLOCK_ROWS) * pitch - (pitch - e)
  const x0 = anchor[0] - wide / 2
  // The annotation group sits outside the Y-flip group: convert geographic-Y-up to screen-Y-down.
  const y0 = (flipY ? k - anchor[1] : anchor[1]) - tall / 2

  const block = svgEl("g", { "data-drilldown-block": "", "data-region-id": id })
  const labelText = !compact && seats.labelFact ? facts[seats.labelFact]?.trim() || null : null
  const m = e * 0.6
  const top = labelText ? y0 - e * 0.45 - e * 1.9 : y0 - m
  const box = {
    x: x0 - m,
    y: top - m * 0.5,
    width: Math.max(wide, labelText ? e * 3.2 : 0) + 2 * m,
    height: y0 + tall + m - (top - m * 0.5),
  }
  if (plinth) block.appendChild(svgEl("rect", { "data-block-plinth": "", ...box, rx: e * 0.35 }))
  block.appendChild(svgEl("rect", { "data-block-hit": "", ...box }))
  squares.forEach((sq, i) => {
    const inset = sq.color === null ? VACANCY_INSET_PX * unitsPerPx : 0
    const rect = svgEl("rect", {
      "data-block-seat": sq.color === null ? "vacant" : "filled",
      x: x0 + Math.floor(i / BLOCK_ROWS) * pitch + inset,
      y: y0 + (i % BLOCK_ROWS) * pitch + inset,
      width: e - 2 * inset,
      height: e - 2 * inset,
    })
    if (sq.color !== null) rect.style.fill = sq.color
    block.appendChild(rect)
  })
  if (labelText) {
    // Browsers clamp font-size at 10000px and a viewBox can be millions of units across,
    // so the label rides in a scaled group with a small font.
    const scale = (e * 1.9) / LABEL_EM
    const tg = svgEl("g", { transform: `translate(${x0} ${y0 - e * 0.45}) scale(${scale})` })
    const t = svgEl("text", {
      "data-block-label": "",
      "font-size": LABEL_EM,
      // Optical alignment: a leading "1" puts its stem ~2px right of where other glyphs' mass sits.
      x: /^1/.test(labelText) ? -ONE_NUDGE_EM : 0,
    })
    t.textContent = labelText
    tg.appendChild(t)
    block.appendChild(tg)
  }
  return block
}

export function blockIn(group: Element, regionId: string): SVGGElement | null {
  return group.querySelector<SVGGElement>(
    `g[data-drilldown-block][data-region-id="${cssEscape(regionId)}"]`,
  )
}

/**
 * What a block actually draws, in the block's own units. Measured on the group, since a label
 * rides in a scaled group whose `getBBox` is in units of its own. The two rectangles built
 * from a guess at the label's width are folded away first, or the answer is the guess.
 */
export function contentBounds(block: Element | null): DOMRect | null {
  if (!(block instanceof SVGGraphicsElement)) return null
  const guessed = [...block.children].filter(
    (c) => c.hasAttribute("data-block-plinth") || c.hasAttribute("data-block-hit"),
  )
  const held = guessed.map((c) => [c.getAttribute("width"), c.getAttribute("height")] as const)
  for (const c of guessed) {
    c.setAttribute("width", "0")
    c.setAttribute("height", "0")
  }
  const box = block.getBBox()
  guessed.forEach((c, i) => {
    const [w, h] = held[i]!
    if (w !== null) c.setAttribute("width", w)
    if (h !== null) c.setAttribute("height", h)
  })
  return box.width > 0 && box.height > 0 ? box : null
}

/**
 * Cut each plinth to what its block actually holds: the label's width is the browser's to
 * know, and "SCOTUS" is twice the guess the box is built with. `contentBounds` ignores the
 * plinth and the hit rect, so running this twice says what running it once did.
 */
export function cutPlinths(group: SVGGElement): void {
  for (const plinth of group.querySelectorAll<SVGRectElement>("rect[data-block-plinth]")) {
    const box = contentBounds(plinth.parentElement)
    if (!box) continue
    const pad = Number(plinth.getAttribute("rx")) || 0
    plinth.setAttribute("x", String(box.x - pad))
    plinth.setAttribute("y", String(box.y - pad))
    plinth.setAttribute("width", String(box.width + pad * 2))
    plinth.setAttribute("height", String(box.height + pad * 2))
  }
}

/**
 * How far a block swells. A child map's own parent sits in the gutter and is selected the
 * whole time the reader is on that map, so the swell says nothing there (`stuck`).
 */
export function blockScale(selected: boolean, hovered: boolean, stuck: boolean): number {
  return selected && !stuck ? BLOCK_SCALE_SELECTED : hovered ? BLOCK_SCALE_HOVER : 1
}

/** Eases each block's squares to the scale asked for, one animation a block. */
export class BlockScaler {
  private readonly state = new WeakMap<SVGGElement, { raf: number | null; scale: number }>()

  scaleOf(block: SVGGElement): number {
    return this.state.get(block)?.scale ?? 1
  }

  animate(block: SVGGElement, target: number): void {
    const state = this.state.get(block) ?? { raf: null, scale: 1 }
    this.state.set(block, state)
    if (state.raf !== null) {
      caf(state.raf)
      state.raf = null
    }
    const squares = block.querySelectorAll<SVGRectElement>("rect[data-block-seat]")
    const apply = (k: number): void => {
      state.scale = k
      const t = k === 1 ? "" : `scale(${k})`
      squares.forEach((sq) => {
        sq.style.transform = t
      })
    }
    const from = state.scale
    if (from === target || reducedMotion()) {
      apply(target)
      return
    }
    const t0 = nowMs()
    const step = (): void => {
      const t = Math.min(1, (nowMs() - t0) / BLOCK_SCALE_MS)
      const eased = 1 - (1 - t) ** 3
      apply(t < 1 ? from + (target - from) * eased : target)
      state.raf = t < 1 ? raf(step) : null
    }
    step()
  }
}

/** A declared anchor, checked rather than trusted: it arrives through the payload like anything else. */
export function toAnchor(value: readonly number[] | undefined): [number, number] | null {
  if (!value || value.length !== 2) return null
  const [x, y] = value
  return Number.isFinite(x) && Number.isFinite(y) ? [x as number, y as number] : null
}

/** An anchor written into a fact as `"x,y"` (or space-separated). */
export function parseAnchor(value: string | undefined): [number, number] | null {
  if (!value) return null
  const parts = value.split(/[\s,]+/).map(Number)
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null
  return [parts[0]!, parts[1]!]
}
