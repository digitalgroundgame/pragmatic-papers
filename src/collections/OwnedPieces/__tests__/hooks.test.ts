import { beforeEach, describe, expect, it, vi } from "vitest"

import { deleteOwnedPieces, keepOwnedPieces, recordOwnership } from "../hooks"

const db = { count: vi.fn(), delete: vi.fn() }
const req = { payload: db, user: { id: 3 } }

const save = (data: object, originalDoc?: object) =>
  recordOwnership({
    data,
    originalDoc,
    operation: originalDoc ? "update" : "create",
    req,
  } as never)

beforeEach(() => {
  vi.resetAllMocks()
  db.count.mockResolvedValue({ totalDocs: 0 })
})

describe("recordOwnership", () => {
  const given = { user: 7, piece: 2, source: "given" }

  it("writes down who gave a piece, and when", async () => {
    expect(await save(given)).toEqual({ ...given, givenBy: 3, givenAt: expect.any(String) })
  })

  it("leaves a date nobody knows empty, and names nobody for a piece that was earned", async () => {
    expect(await save({ ...given, source: "earned", givenAt: null })).toEqual({
      ...given,
      source: "earned",
      givenAt: null,
    })
  })

  it("refuses to give someone the same piece twice, but lets them earn it too", async () => {
    db.count.mockResolvedValue({ totalDocs: 1 })
    await expect(save(given)).rejects.toMatchObject({
      data: { errors: [{ path: "piece", message: "They've already been given this piece." }] },
    })
    await expect(save({ ...given, source: "earned" })).resolves.toBeTruthy()
  })

  it("doesn't give one back to someone who has been given another since", async () => {
    db.count.mockResolvedValue({ totalDocs: 1 })
    const back = save({ revoked: false }, { ...given, revoked: true })
    await expect(back).rejects.toMatchObject({ data: { errors: [{ path: "piece" }] } })
    expect(db.count.mock.calls[0]?.[0].where.and.slice(0, 2)).toEqual([
      { user: { equals: 7 } },
      { piece: { equals: 2 } },
    ])
  })

  it("writes down who took it back, once, and clears that when it's given back", async () => {
    const taken = await save({ revoked: true }, { revoked: false })
    expect(taken).toEqual({ revoked: true, revokedBy: 3, revokedAt: expect.any(String) })
    expect(await save({ revoked: true }, { revoked: true })).toEqual({ revoked: true })
    expect(await save({ revoked: false }, { revoked: true })).toEqual({
      revoked: false,
      revokedAt: null,
      revokedBy: null,
      revokedReason: null,
    })
  })
})

it("deletes what someone had with their account", async () => {
  await deleteOwnedPieces({ id: 7, req } as never)
  expect(db.delete).toHaveBeenCalledWith(
    expect.objectContaining({ collection: "owned-pieces", where: { user: { equals: 7 } } }),
  )
})

it("keeps a piece that a reader has from being deleted", async () => {
  await expect(keepOwnedPieces({ id: 2, req } as never)).resolves.toBeUndefined()
  db.count.mockResolvedValue({ totalDocs: 1 })
  await expect(keepOwnedPieces({ id: 2, req } as never)).rejects.toMatchObject({ status: 409 })
})
