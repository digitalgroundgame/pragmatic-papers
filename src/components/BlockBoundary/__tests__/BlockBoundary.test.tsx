import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock("@/sentryClient", () => ({ captureException }))

import { BlockBoundary } from ".."

let broken = true
const Block = (): React.ReactNode => {
  if (broken) throw new Error("block threw")
  return <p>The map</p>
}

const renderPage = () =>
  render(
    <>
      <p>The article</p>
      <BlockBoundary what="This map">
        <Block />
      </BlockBoundary>
    </>,
  )

beforeEach(() => {
  broken = true
  captureException.mockClear()
  // React logs every error a boundary catches.
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe("BlockBoundary", () => {
  it("keeps the rest of the page when what's inside throws, and reports it", () => {
    renderPage()
    expect(screen.getByText("The article")).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("This map couldn't load.")
    expect(captureException).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: "block threw" }),
      { mechanism: { handled: true, type: "auto.function.nextjs.block_error" } },
    )
  })

  it("renders the block again when asked to", () => {
    renderPage()
    broken = false
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(screen.getByText("The map")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
