import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockRevalidateTag, mockRevalidatePath, mockPurgeEdgeCache } = vi.hoisted(() => ({
  mockRevalidateTag: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockPurgeEdgeCache: vi.fn(),
}))

vi.mock("next/cache", () => ({
  revalidateTag: mockRevalidateTag,
  revalidatePath: mockRevalidatePath,
}))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: mockPurgeEdgeCache }))

const { revalidateSiteSettings } = await import("../hooks/revalidateSiteSettings")

const doc = { experiments: { interactives: true }, comments: { maxLinks: 2 }, updatedAt: "2" }
const before = { ...doc, experiments: { interactives: false }, updatedAt: "1" }
const logger = { info: vi.fn() }

const args = (disableRevalidate: boolean, previousDoc: object = before) =>
  ({ doc, previousDoc, req: { payload: { logger }, context: { disableRevalidate } } }) as never

beforeEach(() => {
  vi.clearAllMocks()
})

describe("revalidateSiteSettings", () => {
  it("clears Next's cache and purges the edge", () => {
    expect(revalidateSiteSettings(args(false))).toBe(doc)
    expect(mockRevalidateTag).toHaveBeenCalledWith("global_site-settings", "max")
    expect(mockRevalidatePath).toHaveBeenCalledWith("/", "layout")
    expect(mockPurgeEdgeCache).toHaveBeenCalledWith(logger, "site settings saved")
  })

  it.each([
    ["comments", { ...doc, comments: { maxLinks: 7 }, updatedAt: "1" }],
    ["likes", { ...doc, likes: { showCounts: true }, updatedAt: "1" }],
  ])("keeps the cached pages when only the %s tab changed", (_tab, previousDoc) => {
    expect(revalidateSiteSettings(args(false, previousDoc))).toBe(doc)
    expect(mockRevalidateTag).not.toHaveBeenCalled()
    expect(mockRevalidatePath).not.toHaveBeenCalled()
    expect(mockPurgeEdgeCache).not.toHaveBeenCalled()
  })

  it("clears them when the site is renamed", () => {
    revalidateSiteSettings(args(false, { ...doc, general: { siteName: "Old" }, updatedAt: "1" }))
    expect(mockRevalidateTag).toHaveBeenCalledWith("global_site-settings", "max")
    expect(mockPurgeEdgeCache).toHaveBeenCalledOnce()
  })

  it("clears the cache on the first save", () => {
    revalidateSiteSettings(args(false, {}))
    expect(mockPurgeEdgeCache).toHaveBeenCalledOnce()
  })

  it("does nothing when revalidation is disabled", () => {
    expect(revalidateSiteSettings(args(true))).toBe(doc)
    expect(mockRevalidateTag).not.toHaveBeenCalled()
    expect(mockPurgeEdgeCache).not.toHaveBeenCalled()
  })
})
