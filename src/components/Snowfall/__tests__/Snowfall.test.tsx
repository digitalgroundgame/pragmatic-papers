import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import React from "react"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Snowfall } from ".."
import { isSnowSeason, setSnowStopped } from "../snow"
import { SnowToggle } from "../SnowToggle"

const christmas = new Date(2026, 11, 25)
const summer = new Date(2026, 6, 4)

const page = (today: Date) => (
  <>
    <Snowfall today={today} />
    <SnowToggle today={today} />
  </>
)
const snowfall = () => document.querySelector("[data-slot=snowfall]")
const pile = () => document.querySelector("[data-slot=snow-pile]")

beforeEach(() => setSnowStopped(false))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetModules()
})

describe("isSnowSeason", () => {
  it.each([
    [new Date(2026, 10, 30, 23, 59), false],
    [new Date(2026, 11, 1), true],
    [new Date(2026, 11, 31, 23, 59), true],
    [new Date(2027, 0, 1, 23, 59), true],
    [new Date(2027, 0, 2), false],
  ])("%s: %s", (date, expected) => {
    expect(isSnowSeason(date)).toBe(expected)
  })
})

describe("Snowfall", () => {
  it("falls in season, in front of the page, hidden from screen readers and clicks", () => {
    render(page(christmas))
    expect(snowfall()).toHaveAttribute("aria-hidden", "true")
    expect(snowfall()).toHaveClass("z-50", "pointer-events-none", "motion-reduce:hidden")
  })

  it("keeps the pile at the bottom of the screen, clicks passing through it", () => {
    render(page(christmas))
    expect(pile()).toHaveClass("sticky", "bottom-0", "pointer-events-none")
  })

  it("renders nothing out of season, the button included", () => {
    const { container } = render(page(summer))
    expect(container).toBeEmptyDOMElement()
  })

  it("stays out of the server's HTML, which is cached past the season", () => {
    expect(renderToString(page(christmas))).toBe("")
  })

  it("stops and starts again from the button, the pile with it", () => {
    render(page(christmas))
    expect(pile()).toHaveAttribute("aria-hidden", "true")
    fireEvent.click(screen.getByRole("button", { name: "Stop the snow" }))
    expect(snowfall()).not.toBeInTheDocument()
    expect(pile()).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Let it snow" }))
    expect(snowfall()).toBeInTheDocument()
    expect(pile()).toBeInTheDocument()
  })

  it("remembers on the next visit that the reader stopped it", async () => {
    setSnowStopped(true)
    vi.resetModules()
    const { Snowfall: NextVisit } = await import("..")
    render(<NextVisit today={christmas} />)
    expect(snowfall()).not.toBeInTheDocument()
  })

  it("still stops where storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked")
    })
    render(page(christmas))
    fireEvent.click(screen.getByRole("button", { name: "Stop the snow" }))
    expect(snowfall()).not.toBeInTheDocument()
  })
})
