import type { BlocksField, Field, TabsField } from "payload"
import { describe, expect, it } from "vitest"

import { Pages } from ".."

const tabs = (Pages.fields.find((f) => f.type === "tabs") as TabsField).tabs
const tab = (label: string) => tabs.find((t) => t.label === label)!
const layout = tab("Content").fields.find((f) => "name" in f && f.name === "layout") as BlocksField

type FilterArgs = Parameters<Extract<BlocksField["filterOptions"], (...a: never) => unknown>>[0]
const offered = (key: string | null) =>
  (layout.filterOptions as (args: FilterArgs) => true | string[])({
    data: { key },
  } as unknown as FilterArgs)
const shown = (label: string, key: string | null) =>
  (tab(label).admin!.condition as (data: Record<string, unknown>) => boolean)({ key })

describe("Pages", () => {
  it("offers the Topics list only on the Topics page", () => {
    expect(offered("topics")).toBe(true)
    for (const key of [null, "articles"]) {
      const blocks = offered(key) as string[]
      expect(blocks).not.toContain("topicsList")
      expect(blocks).toContain("content")
      // Every other block the layout holds stays on offer.
      expect(blocks).toHaveLength((layout.blocks ?? []).length - 1)
    }
  })

  it("shows the Aside tab on pages with an aside of their own, and Template on sections", () => {
    expect(shown("Aside", "topics")).toBe(true)
    expect(shown("Aside", "articles")).toBe(false)
    expect(shown("Aside", null)).toBe(false)
    expect(shown("Template", "topics")).toBe(true)
    expect(shown("Template", "articles")).toBe(true)
    expect(shown("Template", null)).toBe(false)
  })

  it("keeps a site page's key and address", () => {
    const names = (fields: Field[]) => fields.flatMap((f) => ("name" in f ? [f.name] : []))
    expect(names(Pages.fields)).toContain("key")
    expect(Pages.hooks?.beforeChange?.[0]?.name).toBe("keepSitePageAddress")
  })
})
