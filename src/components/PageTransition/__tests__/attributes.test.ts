import { beforeEach, describe, expect, it, vi } from "vitest"

const isExperimentEnabled = vi.hoisted(() => vi.fn())
vi.mock("@/globals/SiteSettings/isExperimentEnabled", () => ({ isExperimentEnabled }))

import { pageTransitionsAttributes } from "../attributes"

beforeEach(() => {
  isExperimentEnabled.mockReset()
})

describe("pageTransitionsAttributes", () => {
  it("switches page transitions on while the experiment is on", async () => {
    isExperimentEnabled.mockResolvedValue(true)
    expect(await pageTransitionsAttributes()).toEqual({ "data-page-transitions": "" })
    expect(isExperimentEnabled).toHaveBeenCalledWith("pageTransitions")
  })

  it("leaves them stilled while it's off", async () => {
    isExperimentEnabled.mockResolvedValue(false)
    expect(await pageTransitionsAttributes()).toEqual({})
  })
})
