import { act, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SAMPLE_DESIGN } from "@/components/CampaignPopup/CardPreview"
import { ownCard } from "@/stories/fixtures/ownCard"

import { ARRIVALS, enterCard } from "../cardEntrance"
import { ReaderCard } from "../ReaderCard"

function Card() {
  return (
    <div data-testid="root">
      <ReaderCard {...ownCard} design={SAMPLE_DESIGN} onVerifyEmail={() => undefined} />
    </div>
  )
}

const moved: Element[] = []
const cancel = vi.fn()

beforeEach(() => {
  moved.length = 0
  cancel.mockReset()
  // jsdom draws nothing, so it has neither of these.
  Element.prototype.animate = function (this: Element) {
    moved.push(this)
    return { cancel, onfinish: null } as unknown as Animation
  }
  Image.prototype.decode = async () => undefined
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList)
})

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "animate")
  Reflect.deleteProperty(Image.prototype, "decode")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const start = async () => {
  render(<Card />)
  const root = screen.getByTestId("root")
  const stop = enterCard(root)
  const hidden = root.style.visibility
  await act(() => new Promise((resolve) => setTimeout(resolve)))
  return { root, stop, hidden, front: screen.getByRole("region", { name: "Your card" }) }
}

describe("enterCard", () => {
  it.each(ARRIVALS.map(([name, pieces]) => [name, pieces]))(
    "finds the card's %s where the card draws it",
    async (_, pieces) => {
      const { front } = await start()
      const found = [...front.querySelectorAll(pieces)]
      expect(found).not.toHaveLength(0)
      for (const piece of found) {
        const own = moved.includes(piece) || moved.some((node) => piece.contains(node))
        expect(own).toBe(true)
      }
    },
  )

  it("hides the card until it's ready, and leaves it finished when stopped", async () => {
    const { root, stop, hidden, front } = await start()
    expect(hidden).toBe("hidden")
    expect(root).toBeVisible()
    expect(moved).toContain(front)
    const children = root.childElementCount
    stop()
    expect(cancel).toHaveBeenCalledTimes(moved.length)
    expect(root.childElementCount).toBe(children - 1)
  })

  it("doesn't play once stopped before it's ready", async () => {
    render(<Card />)
    const root = screen.getByTestId("root")
    enterCard(root)()
    await act(() => new Promise((resolve) => setTimeout(resolve)))
    expect(root).toBeVisible()
    expect(moved).toHaveLength(0)
  })

  it("shows the finished card to a reader who asked for less motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    const { hidden } = await start()
    expect(hidden).toBe("")
    expect(moved).toHaveLength(0)
  })
})
