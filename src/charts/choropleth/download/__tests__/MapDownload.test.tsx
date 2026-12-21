import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { downloadMapImage } = vi.hoisted(() => ({
  downloadMapImage: vi.fn(async (_drawing: unknown) => undefined),
}))
vi.mock("../downloadMapImage", () => ({ downloadMapImage }))

import { DownloadMapButton, MapDownloadProvider } from "../MapDownload"

const drawing = { title: "Turnout" } as unknown as React.ComponentProps<
  typeof MapDownloadProvider
>["drawing"]

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderBlock(): void {
  render(
    <div data-interactive-map-block="">
      <span data-map-logo="">
        <svg data-testid="logo" />
      </span>
      <MapDownloadProvider drawing={drawing}>
        <DownloadMapButton />
      </MapDownloadProvider>
    </div>,
  )
}

describe("DownloadMapButton", () => {
  it("renders nothing outside a provider", () => {
    const { container } = render(<DownloadMapButton />)
    expect(container).toBeEmptyDOMElement()
  })

  it("draws the block's map with its logo", async () => {
    renderBlock()
    const button = screen.getByRole("button", { name: "Download map as an image" })
    fireEvent.click(button)

    await waitFor(() =>
      expect(downloadMapImage).toHaveBeenCalledWith({
        ...drawing,
        logo: screen.getByTestId("logo"),
      }),
    )
    await waitFor(() => expect(button).not.toBeDisabled())
  })

  it("logs a failed download and can be tried again", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    downloadMapImage.mockRejectedValueOnce(new Error("no canvas"))
    renderBlock()
    const button = screen.getByRole("button", { name: "Download map as an image" })
    fireEvent.click(button)

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("Could not download the map", expect.any(Error)),
    )
    await waitFor(() => expect(button).not.toBeDisabled())
    error.mockRestore()
  })
})
