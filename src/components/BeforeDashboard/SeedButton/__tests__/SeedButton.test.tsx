import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { toast } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

vi.mock("@payloadcms/ui", () => ({ toast }))

import { SeedButton } from "../index"

/** A seed endpoint that streams these events as NDJSON. */
function mockSeed(events: unknown[]): void {
  const body = events.map((e) => `${JSON.stringify(e)}\n`).join("")
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body)),
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function click(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole("button"))
  })
}

describe("SeedButton", () => {
  it("shows the seed's progress and then that it's done", async () => {
    mockSeed([
      { type: "progress", message: "Seeding users", step: 1, total: 2 },
      { type: "success" },
    ])
    render(<SeedButton />)
    await click()

    expect(fetch).toHaveBeenCalledWith("/next/seed", { method: "POST", credentials: "include" })
    expect(toast).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalled()
    expect(screen.getByText(/\(done!\)/)).toBeInTheDocument()

    await click()
    expect(toast.info).toHaveBeenCalledWith("Database already seeded.")
  })

  it("shows the error a seed reports", async () => {
    mockSeed([{ type: "error", message: "Disk full" }])
    render(<SeedButton />)
    await click()

    expect(toast.error).toHaveBeenCalledWith("Disk full", { id: "seed" })
    expect(screen.getByText(/error: Disk full/)).toBeInTheDocument()
  })

  it("says when the endpoint can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 403 })),
    )
    render(<SeedButton />)
    await click()

    expect(screen.getByText(/error: Failed to connect to seed endpoint\./)).toBeInTheDocument()
  })
})
