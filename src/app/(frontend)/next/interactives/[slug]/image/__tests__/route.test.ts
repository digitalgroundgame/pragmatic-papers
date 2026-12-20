import { beforeEach, describe, expect, it, vi } from "vitest"

import { composeOverview } from "@/plugins/interactives/compose"
import { federalCourtsProfile } from "@/plugins/interactives/federal-courts"
import data from "@/plugins/interactives/federal-courts/fixtures/data.json"
import type { DrilldownData } from "@/plugins/interactives/types"

const { queryInteractiveBySlug, loadInteractiveOverview } = vi.hoisted(() => ({
  queryInteractiveBySlug: vi.fn(),
  loadInteractiveOverview: vi.fn(),
}))
vi.mock("@/data/interactives", () => ({ queryInteractiveBySlug, loadInteractiveOverview }))

const { GET } = await import("../route")

const get = (): Promise<Response> =>
  GET(new Request("http://localhost/next/interactives/courts/image"), {
    params: Promise.resolve({ slug: "courts" }),
  })

describe("GET /next/interactives/[slug]/image", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    queryInteractiveBySlug.mockResolvedValue({ id: 5, title: "Courts", profile: "federal-courts" })
    const overview = composeOverview({
      presentation: federalCourtsProfile.presentation,
      geometry: await federalCourtsProfile.loadGeometry(),
      data: data as unknown as DrilldownData,
    })
    loadInteractiveOverview.mockResolvedValue({
      overview,
      generatedAt: data.generatedAt,
      source: data.source,
    })
  })

  it("draws the map as a 1200×630 PNG the edge may keep", async () => {
    const response = await get()
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("image/png")
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400")
    const view = new DataView(await response.arrayBuffer())
    // A PNG's IHDR holds its width and height, big-endian, at bytes 16 and 20.
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630])
  }, 30_000)

  it("is not found for a missing interactive or one with nothing to draw", async () => {
    queryInteractiveBySlug.mockResolvedValueOnce(null)
    expect((await get()).status).toBe(404)
    loadInteractiveOverview.mockResolvedValueOnce(null)
    expect((await get()).status).toBe(404)
  })
})
