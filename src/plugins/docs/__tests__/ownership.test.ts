import type { User } from "@/payload-types"
import type { AccessArgs, PayloadRequest } from "payload"
import { describe, expect, it } from "vitest"

import { creditCreator, editorUnlessClaudes, PEOPLES_DOCS } from "../ownership"

const user = (...roles: string[]) => ({ id: 4, collection: "users", roles }) as unknown as User
const args = (u: User | null) => ({ req: { user: u } }) as unknown as AccessArgs

describe("editorUnlessClaudes", () => {
  it.each(["admin", "chief-editor", "editor"])(
    "lets %s change only the docs people write",
    (role) => {
      expect(editorUnlessClaudes(args(user(role)))).toEqual(PEOPLES_DOCS)
    },
  )

  it.each(["writer", "narrator", "member"])("refuses %s", (role) => {
    expect(editorUnlessClaudes(args(user(role)))).toBe(false)
  })

  it("refuses a reader who isn't signed in", () => {
    expect(editorUnlessClaudes(args(null))).toBe(false)
  })
})

describe("creditCreator", () => {
  const run = (operation: "create" | "update", data: Record<string, unknown>, u: User | null) =>
    creditCreator({
      data,
      operation,
      req: { user: u } as unknown as PayloadRequest,
    } as unknown as Parameters<typeof creditCreator>[0])

  it("credits a doc made in the admin to whoever made it", () => {
    expect(run("create", {}, user("editor"))).toEqual({ author: 4 })
  })

  it("keeps an author it's given, and leaves updates alone", () => {
    expect(run("create", { author: 77 }, user("editor"))).toEqual({ author: 77 })
    expect(run("update", {}, user("editor"))).toEqual({})
    expect(run("create", {}, null)).toEqual({})
  })
})
