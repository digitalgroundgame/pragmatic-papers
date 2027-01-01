import { beforeEach, describe, expect, it, vi } from "vitest"

import { setDefaultRewards, setRewardsOnPublish } from "../defaultRewards"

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
  db.find.mockImplementation(async ({ collection }: { collection: string }) => {
    if (collection === "achievements") return { docs: gives ? [{ id: 4, gives }] : [] }
    return { docs: seal ? [{ id: 9 }] : [] }
  })

const run = () => setDefaultRewards(db as never)

beforeEach(() => {
  vi.resetAllMocks()
  seeded.clear()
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
    await save("gold-seal", "create")
    await save("embossed-seal", "update")
    expect(db.find).not.toHaveBeenCalled()

    await save("embossed-seal", "create")
    expect(db.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { gives: [9] }, req: { payload: db } }),
    )
  })
})
