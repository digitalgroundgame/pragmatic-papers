import { describe, expect, it, vi } from "vitest"

import { startWithUsersDefault } from "../startWithUsersDefault"

const hook = startWithUsersDefault({
  field: "allowLikes",
  userField: "defaultAllowLikes",
  usersSlug: "users",
})

const run = async (
  args: Record<string, unknown>,
  {
    operation = "create",
    user = { id: 7, collection: "users" } as object | null,
    account = { defaultAllowLikes: false } as object | null,
  } = {},
) => {
  const findByID = vi.fn(async () => account)
  const result = await hook({
    args,
    operation,
    req: { user, payload: { findByID } },
  } as unknown as Parameters<typeof hook>[0])
  return { result, findByID }
}

describe("startWithUsersDefault", () => {
  it("fills the field from the creator's account, beside what was sent", async () => {
    const { result, findByID } = await run({ data: { title: "New" }, draft: true })
    expect(result).toEqual({ data: { title: "New", allowLikes: false }, draft: true })
    expect(findByID).toHaveBeenCalledWith(expect.objectContaining({ collection: "users", id: 7 }))
  })

  it.each([
    ["a value was sent", { data: { allowLikes: true } }, {}],
    ["it's a copy", { data: {}, duplicateFromID: 3 }, {}],
    ["it's an update", { data: {} }, { operation: "update" }],
    ["nobody is signed in", { data: {} }, { user: null }],
    ["someone from another collection is", { data: {} }, { user: { id: 7, collection: "bots" } }],
    ["the account has no choice", { data: {} }, { account: { defaultAllowLikes: null } }],
    ["the account is gone", { data: {} }, { account: null }],
  ])("changes nothing when %s", async (_why, args, options) => {
    expect((await run(args, options)).result).toBe(args)
  })
})
