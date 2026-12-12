// @vitest-environment node
import type { Access } from "payload"
import { describe, expect, it, vi } from "vitest"

import { hideTrashFromReaders, trashOrAdmin } from "../trash"

const as = (roles: string[] | null, data?: Record<string, unknown>) =>
  ({ req: { user: roles ? { id: 1, roles } : null }, data }) as never
const trashing = { deletedAt: "2026-12-12T00:00:00.000Z" }

describe("trashOrAdmin", () => {
  const ownOnly: Access = () => ({ createdBy: { equals: 1 } })

  it("lets whoever the access allows move a document to the trash", async () => {
    expect(await trashOrAdmin(ownOnly)(as(["writer"], trashing))).toEqual({
      createdBy: { equals: 1 },
    })
  })

  it("leaves deleting for good to admins and chief editors, within the access", async () => {
    expect(await trashOrAdmin(ownOnly)(as(["editor"]))).toBe(false)
    expect(await trashOrAdmin(ownOnly)(as(["chief-editor"]))).toEqual({ createdBy: { equals: 1 } })
    expect(await trashOrAdmin(ownOnly)(as(["admin"]))).toEqual({ createdBy: { equals: 1 } })
    expect(await trashOrAdmin(() => false)(as(["admin"]))).toBe(false)
  })

  it("doesn't ask the access when it refuses", async () => {
    const access = vi.fn(() => true)
    expect(await trashOrAdmin(access)(as(null))).toBe(false)
    expect(access).not.toHaveBeenCalled()
  })
})

describe("hideTrashFromReaders", () => {
  const notTrashed = { deletedAt: { exists: false } }

  it("leaves staff reading the trash", async () => {
    expect(await hideTrashFromReaders(() => true)(as(["writer"]))).toBe(true)
    expect(await hideTrashFromReaders(() => true)(as(["narrator"]))).toBe(true)
  })

  it("keeps everyone else out of it", async () => {
    expect(await hideTrashFromReaders(() => true)(as(null))).toEqual(notTrashed)
    expect(await hideTrashFromReaders(() => true)(as(["member"]))).toEqual(notTrashed)
    const published = { _status: { equals: "published" } }
    expect(await hideTrashFromReaders(() => published)(as(null))).toEqual({
      and: [published, notTrashed],
    })
    expect(await hideTrashFromReaders(() => false)(as(null))).toBe(false)
  })
})
