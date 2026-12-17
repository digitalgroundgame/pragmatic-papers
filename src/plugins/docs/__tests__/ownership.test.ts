import type { User } from "@/payload-types"
import type { AccessArgs, PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import { creditCreator, editorUnlessClaudes, PEOPLES_DOCS, takeOverEndpoint } from "../ownership"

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

describe("takeOverEndpoint", () => {
  const call = async (
    u: User | null,
    { id = "12", doc = { id: 12, writtenByClaude: true } as Record<string, unknown> | null } = {},
  ) => {
    const update = vi.fn(async () => ({}))
    const req = {
      user: u,
      routeParams: id ? { id } : {},
      payload: {
        findByID: vi.fn(async () => {
          if (!doc) throw new Error("Not Found")
          return doc
        }),
        update,
      },
    } as unknown as PayloadRequest
    const response = await takeOverEndpoint.handler(req)
    return { status: response.status, body: await response.json(), update }
  }

  it("makes the editor the doc's author and clears Claude's flag", async () => {
    const { status, update } = await call(user("editor"))
    expect(status).toBe(200)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 12, data: { author: 4, writtenByClaude: false } }),
    )
  })

  it.each(["writer", "narrator", "member"])("refuses %s", async (role) => {
    const { status, update } = await call(user(role))
    expect(status).toBe(403)
    expect(update).not.toHaveBeenCalled()
  })

  it("refuses a reader who isn't signed in", async () => {
    expect((await call(null)).status).toBe(403)
  })

  it("answers 400 without an id, 404 for a doc that isn't there, 409 for a person's doc", async () => {
    expect((await call(user("editor"), { id: "" })).status).toBe(400)
    expect((await call(user("editor"), { doc: null })).status).toBe(404)
    const { status, update } = await call(user("editor"), {
      doc: { id: 12, writtenByClaude: false },
    })
    expect(status).toBe(409)
    expect(update).not.toHaveBeenCalled()
  })
})
