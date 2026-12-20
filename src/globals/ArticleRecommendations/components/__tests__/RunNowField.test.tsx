import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock("@payloadcms/ui", () => ({
  Button: ({
    children,
    disabled,
    onClick,
  }: {
    children: React.ReactNode
    disabled?: boolean
    onClick?: () => void
  }) => (
    <button disabled={disabled} onClick={onClick} type="button">
      {children}
    </button>
  ),
  toast,
}))

import { RunNowField } from "../RunNowField"

function mockFetch(response: { ok?: boolean; status?: number; body?: unknown }): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: response.ok ?? true,
      status: response.status ?? 200,
      json: async () => response.body ?? {},
    })),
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

describe("RunNowField", () => {
  it("runs the job and names it", async () => {
    mockFetch({ body: { jobId: 12 } })
    render(<RunNowField />)
    await click()

    expect(fetch).toHaveBeenCalledWith("/api/article-recommendations/run", {
      method: "POST",
      credentials: "include",
    })
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("id 12"))
    expect(screen.getByRole("button")).not.toBeDisabled()
  })

  it("says when the run was refused", async () => {
    mockFetch({ ok: false, status: 403 })
    render(<RunNowField />)
    await click()

    expect(toast.error).toHaveBeenCalledWith("Failed to run: HTTP 403")
    expect(screen.getByRole("button")).toHaveTextContent("Run recommendations now")
  })
})
