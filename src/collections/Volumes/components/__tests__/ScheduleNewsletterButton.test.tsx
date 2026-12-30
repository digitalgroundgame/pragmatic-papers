import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

const { toast, documentInfo } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  documentInfo: { id: 4 as number | undefined },
}))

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
  useDocumentInfo: () => documentInfo,
}))

import { ScheduleNewsletterButton } from "../ScheduleNewsletterButton"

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
  documentInfo.id = 4
})

async function click(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole("button"))
  })
}

describe("ScheduleNewsletterButton", () => {
  it("asks for a save before a new volume can be scheduled", () => {
    documentInfo.id = undefined
    render(<ScheduleNewsletterButton />)
    expect(screen.getByRole("button")).toBeDisabled()
    expect(screen.getByRole("button")).toHaveTextContent("save first")
  })

  it("schedules the volume's campaigns and says what changed", async () => {
    mockFetch({ body: { created: 2, updated: 1 } })
    render(<ScheduleNewsletterButton />)
    await click()

    expect(fetch).toHaveBeenCalledWith("/api/volumes/4/schedule-newsletter", {
      method: "POST",
      credentials: "include",
    })
    expect(toast.success).toHaveBeenCalledWith("Newsletter: scheduled 2 new, updated 1.")
    expect(screen.getByRole("button")).not.toBeDisabled()
  })

  it("says when articles were left alone because theirs already went out", async () => {
    mockFetch({ body: { created: 0, updated: 0, alreadySent: 3 } })
    render(<ScheduleNewsletterButton />)
    await click()

    expect(toast.success).toHaveBeenCalledWith("Newsletter: left 3 already sent or sending.")
  })

  it("says when nothing needed changing", async () => {
    mockFetch({ body: {} })
    render(<ScheduleNewsletterButton />)
    await click()

    expect(toast.success).toHaveBeenCalledWith(
      "Newsletter: no changes — all campaigns are up to date.",
    )
  })

  it("shows the server's reason when scheduling fails", async () => {
    mockFetch({ ok: false, status: 500, body: { error: "Listmonk is down" } })
    render(<ScheduleNewsletterButton />)
    await click()

    expect(toast.error).toHaveBeenCalledWith("Could not schedule newsletter: Listmonk is down")
    expect(screen.getByRole("button")).toHaveTextContent("Schedule newsletter campaigns")
  })
})
