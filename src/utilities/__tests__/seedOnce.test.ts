import { beforeEach, describe, expect, it, vi } from "vitest"

import { forgetSeeded, seedOnce } from "../seedOnce"

const kv = { has: vi.fn(), set: vi.fn(), keys: vi.fn(), delete: vi.fn() }
const payload = { kv } as never
const exists = vi.fn()
const create = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  kv.has.mockResolvedValue(false)
  exists.mockResolvedValue(false)
  create.mockResolvedValue({})
})

describe("seedOnce", () => {
  it("creates what the site has never had, and remembers it", async () => {
    await expect(seedOnce(payload, "pages", "feeds", { exists, create })).resolves.toBe("created")
    expect(create).toHaveBeenCalledOnce()
    expect(kv.set).toHaveBeenCalledWith("seeded:pages:feeds", expect.any(Object))
  })

  it("keeps what the site already has, and remembers it", async () => {
    exists.mockResolvedValue(true)
    await expect(seedOnce(payload, "pages", "feeds", { exists, create })).resolves.toBe("existing")
    expect(create).not.toHaveBeenCalled()
    expect(kv.set).toHaveBeenCalledWith("seeded:pages:feeds", expect.any(Object))
  })

  it("does nothing once the site was seeded with it, even if it's gone", async () => {
    kv.has.mockResolvedValue(true)
    await expect(seedOnce(payload, "pages", "feeds", { exists, create })).resolves.toBe(
      "seededBefore",
    )
    expect(exists).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
    expect(kv.set).not.toHaveBeenCalled()
  })

  it("remembers nothing when creating fails, so the next deploy tries again", async () => {
    create.mockRejectedValue(new Error("connection refused"))
    await expect(seedOnce(payload, "pages", "feeds", { exists, create })).rejects.toThrow()
    expect(kv.set).not.toHaveBeenCalled()
  })
})

describe("forgetSeeded", () => {
  it("deletes the seeded marks and leaves other keys alone", async () => {
    kv.keys.mockResolvedValue(["seeded:pages:topics", "doc-source:docs:pages", "seeded:awards:x"])
    await forgetSeeded(payload)
    expect(kv.delete.mock.calls.map(([key]) => key)).toEqual([
      "seeded:pages:topics",
      "seeded:awards:x",
    ])
  })
})
