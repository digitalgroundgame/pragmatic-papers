import { beforeEach, describe, expect, it, vi } from "vitest"

import { resolveAchievementsConfig } from "@/plugins/achievements"
import { findRule, starterAchievements } from "@/plugins/achievements/rules"
import { achievementsOptions } from "@/plugins/readerAchievements"

import { DEFAULT_REWARDS, setDefaultRewards, setRewardsOnPublish } from "../defaultRewards"

const seeded = new Map<string, unknown>()
const db = {
  find: vi.fn(),
  update: vi.fn(),
  kv: {
    has: async (key: string) => seeded.has(key),
    set: async (key: string, value: unknown) => void seeded.set(key, value),
  },
}

/** What the site has: First article, with the pieces it gives, and the embossed seal. */
const site = ({ gives, seal = true }: { gives?: number[]; seal?: boolean }) =>
  db.find.mockImplementation(async ({ where }: { where: { key: { equals: string } } }) => {
    const key = where.key.equals
    if (key === "first-article") return { docs: gives ? [{ id: 4, gives }] : [] }
    return { docs: seal && key === "embossed-seal" ? [{ id: 9 }] : [] }
  })

const run = () => setDefaultRewards(db as never)

beforeEach(() => {
  vi.resetAllMocks()
  seeded.clear()
})

it("gives a piece with every starter achievement that can give one", () => {
  const giving = starterAchievements(resolveAchievementsConfig(achievementsOptions)).filter(
    ({ rule }) => findRule(rule)?.source !== "account",
  )
  expect(Object.keys(DEFAULT_REWARDS)).toEqual(giving.map(({ key }) => key))
})

describe("setDefaultRewards", () => {
  it("waits for both the achievement and its piece, then sets it", async () => {
    site({ seal: true })
    await run()
    site({ gives: [], seal: false })
    await run()
    expect(db.update).not.toHaveBeenCalled()

    site({ gives: [] })
    await run()
    expect(db.update).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ collection: "achievements", id: 4, data: { gives: [9] } }),
    )
  })

  it("leaves one an editor cleared, or had already chosen", async () => {
    site({ gives: [3] })
    await run()
    site({ gives: [] })
    await run()
    expect(db.update).not.toHaveBeenCalled()
  })
})

describe("setRewardsOnPublish", () => {
  const save = (key: string, operation: string) =>
    setRewardsOnPublish({ doc: { key }, operation, req: { payload: db } } as never)

  it("sets it in the publish's transaction when the piece arrives, and only then", async () => {
    site({ gives: [] })
    await save("silver-seal", "create")
    await save("embossed-seal", "update")
    expect(db.find).not.toHaveBeenCalled()

    await save("embossed-seal", "create")
    expect(db.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { gives: [9] }, req: { payload: db } }),
    )
  })
})
