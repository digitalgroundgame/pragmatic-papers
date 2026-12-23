import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { TextFieldClientProps } from "payload"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { setValue } = vi.hoisted(() => ({ setValue: vi.fn() }))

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
  FieldLabel: () => null,
  TextInput: ({ value }: { value: string }) => <input readOnly value={value} />,
  useDocumentInfo: () => ({ id: 9 }),
  useField: () => ({ value: "data:old", setValue }),
}))

import { BlurDataURLField } from "../BlurDataURLField"

const props = {
  field: { name: "blurDataURL", label: "Blur" },
  path: "blurDataURL",
} as unknown as TextFieldClientProps

function mockFetch(response: { ok?: boolean; body?: unknown } | Error): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (response instanceof Error) throw response
      return { ok: response.ok ?? true, json: async () => response.body ?? {} }
    }),
  )
}

/** Clicks Regenerate and lets the debounced request finish. */
async function regenerate(): Promise<void> {
  fireEvent.click(screen.getByRole("button"))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500)
  })
}

beforeEach(() => vi.useFakeTimers())

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe("BlurDataURLField", () => {
  it("asks the server for a new placeholder and fills it in", async () => {
    mockFetch({ body: { blurDataURL: "data:new" } })
    render(<BlurDataURLField {...props} />)
    await regenerate()

    expect(fetch).toHaveBeenCalledWith("/api/media/9/regenerate-blur", { method: "POST" })
    expect(setValue).toHaveBeenCalledWith("data:new")
    expect(screen.getByRole("button")).not.toBeDisabled()
  })

  it("keeps the old placeholder when the server refuses", async () => {
    mockFetch({ ok: false })
    render(<BlurDataURLField {...props} />)
    await regenerate()

    expect(setValue).not.toHaveBeenCalled()
    expect(screen.getByRole("button")).toHaveTextContent("Regenerate")
  })

  it("logs a failed request and lets the editor try again", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    mockFetch(new TypeError("offline"))
    render(<BlurDataURLField {...props} />)
    await regenerate()

    expect(error).toHaveBeenCalledWith("Could not regenerate the blur", expect.any(TypeError))
    expect(screen.getByRole("button")).not.toBeDisabled()
    error.mockRestore()
  })
})
