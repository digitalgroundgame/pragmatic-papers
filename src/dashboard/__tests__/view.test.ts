import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import { DASHBOARD_VIEW_KEY, readDashboardView } from "../view"

const requestWith = (
  docs: { value: unknown }[],
  user: unknown = { id: 7, collection: "users" },
) => {
  const find = vi.fn(async () => ({ docs }))
  return { req: { user, payload: { find } } as unknown as PayloadRequest, find }
}

describe("readDashboardView", () => {
  it("is the role dashboard when nothing is saved", async () => {
    expect(await readDashboardView(requestWith([]).req)).toBe("role")
  })

  it("is classic once the user chose it", async () => {
    expect(await readDashboardView(requestWith([{ value: "classic" }]).req)).toBe("classic")
  })

  it("treats any other saved value as the role dashboard", async () => {
    expect(await readDashboardView(requestWith([{ value: "something" }]).req)).toBe("role")
  })

  it("reads only the signed-in user's own preference", async () => {
    const { req, find } = requestWith([])
    await readDashboardView(req)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "payload-preferences",
        where: {
          and: [
            { key: { equals: DASHBOARD_VIEW_KEY } },
            { "user.relationTo": { equals: "users" } },
            { "user.value": { equals: 7 } },
          ],
        },
      }),
    )
  })

  it("reads nothing without a user", async () => {
    const { req, find } = requestWith([], null)
    expect(await readDashboardView(req)).toBe("role")
    expect(find).not.toHaveBeenCalled()
  })
})
