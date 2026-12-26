import type { Access, Config, GroupField, TabsField } from "payload"
import { describe, expect, it } from "vitest"

import { addSettingsTab } from "../addSettingsTab"

const tab = (access: Access = () => true) => ({
  name: "comments",
  label: "Comments",
  access,
  fields: [{ name: "maxLinks", type: "number" as const }],
})
const settings = { slug: "site-settings", fields: [{ type: "tabs", tabs: [] }] }
const other = { slug: "header", fields: [] }
const config = { globals: [other, settings] } as unknown as Config

const groupOf = (result: Config) =>
  (result.globals![1]!.fields[0] as TabsField).tabs[0]!.fields[0] as GroupField

describe("addSettingsTab", () => {
  it("adds a tab to the global it's given, after those already there", () => {
    const result = addSettingsTab(addSettingsTab(config, "site-settings", tab()), "site-settings", {
      ...tab(),
      name: "likes",
      label: "Likes",
    })
    expect(result.globals![0]).toBe(other)
    expect((result.globals![1]!.fields[0] as TabsField).tabs.map(({ label }) => label)).toEqual([
      "Comments",
      "Likes",
    ])
    expect(groupOf(result)).toMatchObject({ name: "comments", fields: tab().fields })
    expect(settings.fields[0]!.tabs).toEqual([])
  })

  it.each([
    ["a yes", true, true],
    ["a no", false, false],
    ["a filter, which a field can't apply", { id: { equals: 1 } }, false],
  ])("opens the tab only on a plain yes: %s", async (_case, answer, expected) => {
    const { access } = groupOf(
      addSettingsTab(
        config,
        "site-settings",
        tab(() => answer),
      ),
    )
    const args = { req: {} } as never
    expect(await access!.read!(args)).toBe(expected)
    expect(await access!.update!(args)).toBe(expected)
  })

  it("says which global is missing its tabs", () => {
    expect(() => addSettingsTab(config, "header", tab())).toThrow('global "header" with a tabs')
    expect(() => addSettingsTab({} as Config, "footer", tab())).toThrow('global "footer"')
  })
})
