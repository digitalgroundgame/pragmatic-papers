import type { ServerProps } from "payload"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DashboardViewSwitch } from "../index"
import { ViewSwitchButton } from "../ViewSwitchButton"

const setPreference = vi.fn(async () => undefined)
const refresh = vi.fn()

vi.mock("@payloadcms/ui/providers/Preferences", () => ({
  usePreferences: () => ({ setPreference }),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

const propsFor = (roles: string[], staffDashboard: boolean, view?: string) =>
  ({
    user: { id: 1, collection: "users", roles },
    payload: {
      findGlobal: vi.fn(async () => ({ experiments: { staffDashboard } })),
      find: vi.fn(async () => ({ docs: view ? [{ value: view }] : [] })),
    },
  }) as unknown as ServerProps

describe("DashboardViewSwitch", () => {
  it("shows nothing while the experiment is off", async () => {
    expect(await DashboardViewSwitch(propsFor(["writer"], false))).toBeNull()
  })

  it("shows nothing to a role whose dashboard is the collection cards anyway", async () => {
    expect(await DashboardViewSwitch(propsFor(["admin"], true))).toBeNull()
  })

  it("shows nothing without a user", async () => {
    expect(await DashboardViewSwitch({ payload: {} } as unknown as ServerProps)).toBeNull()
  })

  it("offers the classic view on a role dashboard", async () => {
    render(await DashboardViewSwitch(propsFor(["writer"], true)))
    expect(screen.getByRole("button", { name: "Switch to classic view" })).toBeInTheDocument()
  })

  it("offers the way back from the classic view", async () => {
    render(await DashboardViewSwitch(propsFor(["editor"], true, "classic")))
    expect(screen.getByRole("button", { name: "Back to my dashboard" })).toBeInTheDocument()
  })
})

describe("ViewSwitchButton", () => {
  beforeEach(() => {
    setPreference.mockClear()
    refresh.mockClear()
  })

  it("saves the classic view, clears a rearranged layout and reloads the dashboard", async () => {
    render(<ViewSwitchButton view="role" />)
    fireEvent.click(screen.getByRole("button", { name: "Switch to classic view" }))
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(setPreference).toHaveBeenNthCalledWith(1, "staff-dashboard-view", "classic")
    expect(setPreference).toHaveBeenNthCalledWith(2, "dashboard-layout", null)
  })

  it("switches back to the role dashboard", async () => {
    render(<ViewSwitchButton view="classic" />)
    fireEvent.click(screen.getByRole("button", { name: "Back to my dashboard" }))
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(setPreference).toHaveBeenNthCalledWith(1, "staff-dashboard-view", "role")
  })
  it("logs a failed save and turns the button back on", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    setPreference.mockRejectedValueOnce(new Error("offline"))
    render(<ViewSwitchButton view="role" />)
    const button = screen.getByRole("button", { name: "Switch to classic view" })
    fireEvent.click(button)
    await waitFor(() => expect(button).toBeEnabled())
    expect(error).toHaveBeenCalledWith("Couldn't switch the dashboard view", expect.any(Error))
    expect(setPreference).toHaveBeenCalledOnce()
    expect(refresh).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
