import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock("@/sentryClient", () => ({ captureException }))

import PageError from "../error"

beforeEach(() => captureException.mockClear())

describe("PageError", () => {
  it("reports the error that took the page down, once, as unhandled", () => {
    const error = new Error("query failed")
    const { rerender } = render(<PageError error={error} retry={vi.fn()} />)
    rerender(<PageError error={error} retry={vi.fn()} />)
    expect(captureException).toHaveBeenCalledExactlyOnceWith(error, {
      mechanism: { handled: false, type: "auto.function.nextjs.page_error" },
    })
  })

  it("offers to try again, and a way home", () => {
    const retry = vi.fn()
    render(<PageError error={new Error("query failed")} retry={retry} />)
    expect(screen.getByRole("alert")).toHaveTextContent("This page didn't load")
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute("href", "/")
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(retry).toHaveBeenCalledOnce()
  })
})
