import type { Config } from "payload"
import { describe, expect, it } from "vitest"

import { parseSeedPreset, seedSwitches } from "../presets"

const config = {
  globals: [
    {
      slug: "site-settings",
      fields: [
        {
          name: "experiments",
          type: "group",
          fields: [
            { name: "betaThing", type: "checkbox", defaultValue: false, custom: { beta: {} } },
            { name: "plainThing", type: "checkbox", defaultValue: false },
            { name: "movedAway", type: "checkbox", admin: { hidden: true } },
          ],
        },
      ],
    },
  ],
  custom: {
    registeredPlugins: [
      { slug: "betaPlugin", beta: {}, switch: { label: "Beta", defaultValue: false } },
      { slug: "stablePlugin", switch: { label: "Stable", defaultValue: true } },
      { slug: "alwaysOn" },
    ],
  },
} as unknown as Pick<Config, "globals" | "custom">

describe("parseSeedPreset", () => {
  it("defaults to full and accepts each preset", () => {
    expect(parseSeedPreset(undefined)).toBe("full")
    expect(parseSeedPreset("")).toBe("full")
    expect(parseSeedPreset("stable")).toBe("stable")
    expect(parseSeedPreset("fresh")).toBe("fresh")
  })

  it("names the presets when given another", () => {
    expect(() => parseSeedPreset("all")).toThrow("use full, stable, fresh")
  })
})

describe("seedSwitches", () => {
  it("turns every visible switch on for full", () => {
    expect(seedSwitches(config, "full")).toEqual({
      experiments: { betaThing: true, plainThing: true },
      plugins: { betaPlugin: true, stablePlugin: true },
    })
  })

  it("turns only the beta ones off for stable", () => {
    expect(seedSwitches(config, "stable")).toEqual({
      experiments: { betaThing: false, plainThing: true },
      plugins: { betaPlugin: false, stablePlugin: true },
    })
  })

  it("leaves each at its default for fresh", () => {
    expect(seedSwitches(config, "fresh")).toEqual({
      experiments: { betaThing: false, plainThing: false },
      plugins: { betaPlugin: false, stablePlugin: true },
    })
  })

  it("has nothing to set without the Settings global or plugins", () => {
    expect(seedSwitches({}, "full")).toEqual({ experiments: {}, plugins: {} })
  })
})
