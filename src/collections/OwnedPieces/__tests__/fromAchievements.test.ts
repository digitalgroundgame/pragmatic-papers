import { beforeEach, describe, expect, it, vi } from "vitest"

import { ACHIEVEMENT_REVOKED, followAward, giveToHolders, givesField } from "../fromAchievements"

const db = { find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn() }
const req = { payload: db }

/** The pieces given, as [reader, piece]. */
const given = () => db.create.mock.calls.map(([{ data }]) => [data.user, data.piece])

beforeEach(() => {
  vi.resetAllMocks()
  db.find.mockResolvedValue({ docs: [] })
  db.findByID.mockResolvedValue({ id: 4, gives: [1, { id: 2 }] })
})

describe("followAward", () => {
  const award = { req, user: "7", achievement: "4" }

  it("gives the achievement's pieces, dated by the award, without giving one twice", async () => {
    db.find.mockResolvedValueOnce({ docs: [] }).mockResolvedValueOnce({
      docs: [{ user: 7, piece: 1 }],
    })
    await followAward({ ...award, held: true, earnedAt: "2026-12-01" } as never)
    expect(db.create).toHaveBeenCalledOnce()
    expect(db.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "owned-pieces",
        data: { user: 7, piece: 2, achievement: 4, source: "earned", givenAt: "2026-12-01" },
      }),
    )
  })

  it("takes them back with it, and gives back only the ones that went with it", async () => {
    db.find.mockResolvedValueOnce({ docs: [{ id: 20 }] })
    await followAward({ ...award, held: false } as never)
    expect(db.create).not.toHaveBeenCalled()
    expect(db.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 20,
        data: { revoked: true, revokedReason: ACHIEVEMENT_REVOKED },
      }),
    )

    db.find.mockClear()
    db.find.mockResolvedValueOnce({ docs: [{ id: 20 }] })
    await followAward({ ...award, held: true } as never)
    expect(db.find.mock.calls[0]?.[0].where.and).toContainEqual({
      revokedReason: { equals: ACHIEVEMENT_REVOKED },
    })
    expect(db.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 20, data: { revoked: false } }),
    )
  })
})

describe("giveToHolders", () => {
  const save = (value: number[] | null, previousValue: number[] | null, operation = "update") =>
    giveToHolders({ value, previousValue, operation, originalDoc: { id: 4 }, req } as never)

  it("gives a piece that was added to everyone who has the achievement", async () => {
    db.find.mockResolvedValueOnce({ docs: [{ user: 7 }, { user: { id: 8 } }] })
    expect(await save([1, 2], [1])).toEqual([1, 2])
    expect(given()).toEqual([
      [7, 2],
      [8, 2],
    ])
  })

  it("does nothing when none was added, or the achievement is new", async () => {
    await save([1], [1, 2])
    await save(null, null)
    await save([1], null, "create")
    expect(db.find).not.toHaveBeenCalled()
  })
})

it("is only offered on an achievement that's awarded or given", () => {
  const condition = (rule: string) =>
    "admin" in givesField && (givesField.admin?.condition as (data: object) => boolean)({ rule })
  expect(["manual", "firstArticle", "verified"].map(condition)).toEqual([true, true, false])
})
