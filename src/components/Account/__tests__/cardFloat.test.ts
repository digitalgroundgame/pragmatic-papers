// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { floatCard, heldAt } from "../cardFloat"

const held = (beta: number | null, gamma: number | null, turned?: number) => {
  const lean = heldAt({ beta, gamma }, turned)
  return lean && { x: Math.round(lean.x) + 0, y: Math.round(lean.y) + 0 }
}

describe("heldAt", () => {
  it("reads a phone's pitch and roll, its top and right edges going away as positive", () => {
    expect(held(50, 0)).toEqual({ x: -50, y: 0 })
    expect(held(30, 0)!.x).toBeGreaterThan(held(50, 0)!.x)
    expect(held(0, 20)).toEqual({ x: 0, y: 20 })
  })

  it("doesn't jump as an upright phone passes vertical, where the phone's own angles do", () => {
    // The same pose a hair either side of vertical.
    const before = heldAt({ beta: 89.9, gamma: 5 })!
    const after = heldAt({ beta: 90.1, gamma: 5 })!
    expect(Math.abs(before.x - after.x)).toBeLessThan(1)
    expect(Math.abs(before.y - after.y)).toBeLessThan(1)
  })

  it("follows the screen when it's turned on its side", () => {
    // Turned so the phone's right edge is up, and leaning back from upright.
    expect(held(0, -50, 90)).toEqual({ x: -50, y: 0 })
  })

  it("has nothing to say without the sensor", () => {
    expect(held(null, null)).toBeNull()
  })
})

describe("floatCard", () => {
  const cancel = vi.fn()
  let card: HTMLElement
  let shadow: HTMLElement

  beforeEach(() => {
    vi.useFakeTimers()
    cancel.mockReset()
    Element.prototype.animate = () => ({ cancel }) as unknown as Animation
    card = document.createElement("div")
    shadow = document.createElement("div")
  })
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate")
    vi.useRealTimers()
  })

  const hold = (beta: number, gamma: number) =>
    window.dispatchEvent(Object.assign(new Event("deviceorientation"), { beta, gamma }))
  const point = (clientX: number, clientY: number, pointerType = "mouse") =>
    window.dispatchEvent(Object.assign(new Event("pointermove"), { clientX, clientY, pointerType }))
  const leaning = () => {
    const [, x, y] = /rotateX\((.+?)deg\) rotateY\((.+?)deg\)/.exec(card.style.transform) ?? []
    return { x: Number(x), y: Number(y) }
  }

  it("leans with the phone, from however it was held, and never too far", () => {
    const stop = floatCard(card, shadow, 0)
    hold(50, 0)
    vi.advanceTimersByTime(2000)
    expect(leaning()).toEqual({ x: 0, y: 0 })

    hold(50, 10)
    vi.advanceTimersByTime(2000)
    expect(leaning().y).toBeGreaterThan(3)

    hold(0, 0)
    vi.advanceTimersByTime(2000)
    expect(leaning().x).toBeCloseTo(14, 1)
    stop()
  })

  it("leans towards the mouse, and ignores a finger scrolling", () => {
    const stop = floatCard(card, shadow, 0)
    point(window.innerWidth / 2, 0, "touch")
    vi.advanceTimersByTime(2000)
    expect(card.style.transform).toBe("")
    point(window.innerWidth / 2, 0)
    vi.advanceTimersByTime(2000)
    expect(leaning().y).toBeCloseTo(14, 1)
    stop()
  })

  it("holds still without drifting, and still leans", () => {
    const animate = vi.fn(() => ({ cancel }) as unknown as Animation)
    Element.prototype.animate = animate
    const stop = floatCard(card, shadow, 0, false)
    // Only the shadow fading in.
    expect(animate).toHaveBeenCalledOnce()
    point(window.innerWidth / 2, 0)
    vi.advanceTimersByTime(2000)
    expect(leaning().y).toBeCloseTo(14, 1)
    stop()
  })

  it("stops everything it started", () => {
    floatCard(card, shadow, 0)()
    hold(50, 0)
    hold(50, 20)
    point(500, 500)
    vi.advanceTimersByTime(2000)
    expect(card.style.transform).toBe("")
    expect(cancel).toHaveBeenCalledTimes(4)
  })
})
