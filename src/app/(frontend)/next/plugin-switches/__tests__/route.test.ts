import { beforeEach, describe, expect, it, vi } from "vitest"

const getGlobal = vi.hoisted(() => vi.fn())
vi.mock("@/data/globals", () => ({ getGlobal }))

import { GET } from "../route"

describe("/next/plugin-switches", () => {
  beforeEach(() => {
    getGlobal.mockReset()
  })

  it("answers only the switches' on/off map, uncached", async () => {
    getGlobal.mockResolvedValue({
      id: 1,
      switches: { comments: true, tours: false, sso: null, id: "x" },
      updatedAt: "2026-12-18",
    })

    const response = await GET()

    expect(getGlobal).toHaveBeenCalledWith("plugins")
    expect(response.headers.get("cache-control")).toBe("no-store")
    await expect(response.json()).resolves.toEqual({
      switches: { comments: true, tours: false },
    })
  })

  it("answers an empty map when no switch was ever saved", async () => {
    getGlobal.mockResolvedValue({ id: 1 })

    await expect((await GET()).json()).resolves.toEqual({ switches: {} })
  })
})
