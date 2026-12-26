import type { Config } from "payload"
import { describe, expect, it } from "vitest"

import { SiteSettings } from "../config"
import { experimentsGroup } from "../experimentsGroup"

describe("experimentsGroup", () => {
  it("finds the group inside Settings' tabs", () => {
    const names = experimentsGroup({ globals: [SiteSettings] })?.fields.map(
      (field) => "name" in field && field.name,
    )
    expect(names).toContain("tableOfContents")
  })

  it("finds none in a config without Settings", () => {
    expect(experimentsGroup({ globals: [] })).toBeUndefined()
    expect(experimentsGroup({} as Config)).toBeUndefined()
  })
})
