import { beforeEach, describe, expect, it, vi } from "vitest"

const { payload, experiment, plugin, whipCount } = vi.hoisted(() => ({
  payload: { find: vi.fn() },
  experiment: { on: true },
  plugin: {
    findInteractiveBySlug: vi.fn(),
    loadInteractiveOverview: vi.fn(),
    loadInteractiveRegion: vi.fn(),
    loadInteractiveSearchIndex: vi.fn(),
    loadInteractiveGeometry: vi.fn(),
    loadInteractiveGeometryHash: vi.fn(),
  },
  whipCount: { loadWhipCount: vi.fn(), whipCountUpdatedAt: vi.fn() },
}))

vi.mock("@/data/payload", () => ({ getPayloadClient: async () => payload }))
vi.mock("@/globals/SiteSettings/isExperimentEnabled", () => ({
  isExperimentEnabled: async (name: string) => name === "interactives" && experiment.on,
}))
vi.mock("@/plugins/interactives/load", () => plugin)
vi.mock("@/plugins/interactives/whip-count/load", () => whipCount)

const data = await import("../interactives")

const interactive = { id: 5, slug: "courts" } as never

beforeEach(() => {
  experiment.on = true
  vi.clearAllMocks()
})

describe("queryInteractiveBySlug", () => {
  it("finds the interactive with the site's Payload while the experiment is on", async () => {
    plugin.findInteractiveBySlug.mockResolvedValue(interactive)
    await expect(data.queryInteractiveBySlug("courts")).resolves.toBe(interactive)
    expect(plugin.findInteractiveBySlug).toHaveBeenCalledWith(payload, "courts")
  })

  it("finds nothing at any slug while the interactives experiment is off", async () => {
    experiment.on = false
    await expect(data.queryInteractiveBySlug("courts-off")).resolves.toBeNull()
    expect(plugin.findInteractiveBySlug).not.toHaveBeenCalled()
  })
})

describe("the loaders", () => {
  it("hand the plugin's loaders the site's Payload", async () => {
    await data.loadInteractiveOverview(interactive)
    expect(plugin.loadInteractiveOverview).toHaveBeenCalledWith(payload, interactive)
    await data.loadInteractiveRegion(interactive, "ca8")
    expect(plugin.loadInteractiveRegion).toHaveBeenCalledWith(payload, interactive, "ca8")
    await data.loadInteractiveSearchIndex(interactive)
    expect(plugin.loadInteractiveSearchIndex).toHaveBeenCalledWith(payload, interactive)
    await data.loadWhipCount(interactive)
    expect(whipCount.loadWhipCount).toHaveBeenCalledWith(payload, interactive)
    await data.whipCountUpdatedAt(interactive)
    expect(whipCount.whipCountUpdatedAt).toHaveBeenCalledWith(payload, interactive)
  })

  it("pass the geometry loaders through, which need no Payload", () => {
    expect(data.loadInteractiveGeometry).toBe(plugin.loadInteractiveGeometry)
    expect(data.loadInteractiveGeometryHash).toBe(plugin.loadInteractiveGeometryHash)
  })
})
