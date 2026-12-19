import configPromise from "@payload-config"
import type { SanitizedConfig } from "payload"
import { beforeAll, describe, expect, it } from "vitest"

let config: SanitizedConfig
beforeAll(async () => {
  config = await configPromise
})

/** What the sidebar lists: `hidden: true` and `group: false` keep an entry out of it. */
function listed() {
  return [...config.collections, ...config.globals].filter(
    ({ admin }) => admin.hidden !== true && admin.group !== false,
  )
}

describe("the admin sidebar", () => {
  // Payload lists groups in the order of their first entry, collections before globals, so
  // sorting the lists in payload.config.ts (or a plugin's) reorders the sidebar.
  it("lists its groups in this order", () => {
    const groups = [...new Set(listed().map(({ admin }) => admin.group))]
    expect(groups).toEqual(["Content", "Site", "Interactives", "Store", "System", "Help"])
  })

  it("puts every entry in a group", () => {
    const ungrouped = listed()
      .filter(({ admin }) => typeof admin.group !== "string")
      .map(({ slug }) => slug)
    expect(ungrouped).toEqual([])
  })
})
