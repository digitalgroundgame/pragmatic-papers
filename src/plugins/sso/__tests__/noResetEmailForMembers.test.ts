import { describe, expect, it, vi } from "vitest"

import { noResetEmailForMembers } from "../hooks/noResetEmailForMembers"
import type { ResolvedSsoConfig } from "../types"

const config = {
  usersSlug: "users",
  isPayloadUser: (user: Record<string, unknown>) => user.role === "staff",
} as unknown as ResolvedSsoConfig

function run(operation: string, email: unknown, found: Record<string, unknown>[]) {
  const find = vi.fn(async () => ({ docs: found }))
  const args = { data: { email } }
  const result = noResetEmailForMembers(config)({
    args,
    operation,
    req: { payload: { find } },
  } as never)
  return { result, find, args }
}

describe("noResetEmailForMembers", () => {
  it("turns the email off for a member", async () => {
    const { result, find } = run("forgotPassword", " Reader@Example.com ", [{ role: "member" }])
    expect(await result).toEqual({ data: { email: " Reader@Example.com " }, disableEmail: true })
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: { equals: "reader@example.com" } } }),
    )
  })

  it("leaves staff and unknown addresses alone", async () => {
    const staff = run("forgotPassword", "ed@example.com", [{ role: "staff" }])
    expect(await staff.result).toBe(staff.args)
    const nobody = run("forgotPassword", "who@example.com", [])
    expect(await nobody.result).toBe(nobody.args)
  })

  it("does nothing for other operations", async () => {
    const { result, find, args } = run("login", "reader@example.com", [{ role: "member" }])
    expect(await result).toBe(args)
    expect(find).not.toHaveBeenCalled()
  })
})
