import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const ui = vi.hoisted(() => ({ roles: ["editor"] as string[] }))
vi.mock("@payloadcms/ui", () => ({
  useDocumentInfo: () => ({ id: 12 }),
  useAuth: () => ({ user: { id: 1, collection: "users", roles: ui.roles } }),
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
}))

import { TakeOver } from "../components/TakeOver"

const reload = vi.fn()

beforeEach(() => {
  ui.roles = ["editor"]
  vi.stubGlobal("location", { ...window.location, reload })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("TakeOver", () => {
  it("posts to the doc's take-over endpoint and reloads once it's theirs", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    render(<TakeOver />)
    fireEvent.click(screen.getByRole("button", { name: "Take over" }))
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(fetchMock).toHaveBeenCalledWith("/api/docs/12/take-over", {
      method: "POST",
      credentials: "include",
    })
  })

  it("shows the server's reason when it refuses, and lets them try again", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "A person writes this doc already." }, { status: 409 }),
      ),
    )
    render(<TakeOver />)
    fireEvent.click(screen.getByRole("button", { name: "Take over" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("A person writes this doc already.")
    expect(screen.getByRole("button", { name: "Take over" })).toBeEnabled()
    expect(reload).not.toHaveBeenCalled()
  })

  it("says it failed when the request doesn't get through", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline")
      }),
    )
    render(<TakeOver />)
    fireEvent.click(screen.getByRole("button", { name: "Take over" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't take the doc over.")
  })

  it("offers writers no button", () => {
    ui.roles = ["writer"]
    render(<TakeOver />)
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
