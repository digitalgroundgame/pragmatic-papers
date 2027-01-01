import { describe, expect, it, vi } from "vitest"

const getGlobal = vi.hoisted(() => vi.fn())
vi.mock("@/data/globals", () => ({ getGlobal }))

const { getSiteName } = await import("../siteName")
const { siteNameOf } = await import("@/globals/SiteSettings/siteNameOf")

describe.each([
  ["getSiteName", getSiteName],
  ["siteNameOf", () => siteNameOf({ payload: { findGlobal: getGlobal } as never })],
])("%s", (_, read) => {
  it("is the name saved in Settings", async () => {
    getGlobal.mockResolvedValue({ general: { siteName: "The Daily Pragmatist" } })
    expect(await read()).toBe("The Daily Pragmatist")
  })

  it("is The Pragmatic Papers until one is saved", async () => {
    getGlobal.mockResolvedValue({})
    expect(await read()).toBe("The Pragmatic Papers")
  })
})
