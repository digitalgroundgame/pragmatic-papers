import { describe, expect, it } from "vitest"

import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"
import { articlesPage } from "@/collections/Pages/starterPages/articles"
import { topicsPage } from "@/collections/Pages/starterPages/topics"

import {
  ARTICLE_TEMPLATE,
  localArticlesPage,
  localTopicsPage,
  supportPage,
  TOPIC_TEMPLATE,
} from "../layouts"

const sources = (panels: readonly { source: string }[]) => panels.map((panel) => panel.source)

describe("section templates", () => {
  it("keep the starter pages and change only their templates", () => {
    expect({ ...localTopicsPage, template: undefined }).toEqual({
      ...topicsPage,
      template: undefined,
    })
    expect({ ...localArticlesPage, template: undefined }).toEqual({
      ...articlesPage,
      template: undefined,
    })
    expect(localTopicsPage.template?.aside).toBe(TOPIC_TEMPLATE)
    expect(localArticlesPage.template?.aside).toBe(ARTICLE_TEMPLATE)
  })

  it("differ from the code's defaults, so a page showing them shows the template", () => {
    expect(sources(TOPIC_TEMPLATE)).not.toEqual(sources(DEFAULT_ASIDES.topic))
    expect(sources(ARTICLE_TEMPLATE)).not.toEqual(sources(DEFAULT_ASIDES.article))
    expect(TOPIC_TEMPLATE.some((panel) => panel.title)).toBe(true)
    expect(ARTICLE_TEMPLATE.some((panel) => panel.title)).toBe(true)
  })
})

describe("supportPage", () => {
  it("picks the given products and hero media", () => {
    const page = supportPage({ heroMediaId: 7, merchProductIds: [3, 4] })
    expect(page.hero.type).toBe("highImpact")
    expect(page.hero.media).toBe(7)
    expect(page.hero.links).toHaveLength(2)
    expect(page.layout.at(-1)).toMatchObject({
      blockType: "merch",
      source: "filtered",
      selectedProducts: [3, 4],
      limit: 2,
    })
  })

  it("shows the whole store when there are no products to pick", () => {
    const page = supportPage({ heroMediaId: null, merchProductIds: [] })
    expect(page.hero.media).toBeNull()
    expect(page.layout.at(-1)).toMatchObject({ blockType: "merch", source: "all", limit: 6 })
  })
})
