import { getTableConfig, integer, pgTable } from "@payloadcms/db-postgres/drizzle/pg-core"
import { describe, expect, it } from "vitest"

import { ARTICLE_VIEWS_TABLE, articleViewsAfterSchemaInit } from "../schema"

const articles = pgTable("articles", { id: integer("id").primaryKey() })
const schema = (tables: Record<string, unknown>) =>
  ({ tables, relations: {}, enums: {} }) as unknown as Parameters<
    typeof articleViewsAfterSchemaInit
  >[0]["schema"]
const init = (tables: Record<string, unknown>) =>
  articleViewsAfterSchemaInit({ schema: schema(tables) } as Parameters<
    typeof articleViewsAfterSchemaInit
  >[0]) as ReturnType<typeof schema>

describe("articleViewsAfterSchemaInit()", () => {
  it("adds the views table beside Payload's", () => {
    const { tables } = init({ articles })
    expect(Object.keys(tables)).toEqual(["articles", ARTICLE_VIEWS_TABLE])
    const config = getTableConfig(tables[ARTICLE_VIEWS_TABLE] as never)
    expect(config.columns.map((column) => column.name)).toEqual(["article_id", "day", "views"])
    expect(config.foreignKeys).toHaveLength(1)
  })

  it("keeps one row per article and day with a unique index, which the upsert relies on", () => {
    const { tables } = init({ articles })
    const { indexes } = getTableConfig(tables[ARTICLE_VIEWS_TABLE] as never)
    const unique = indexes.filter((index) => index.config.unique)
    expect(unique).toHaveLength(1)
    expect(unique[0]!.config.name).toBe("article_views_article_day_idx")
    expect(unique[0]!.config.columns.map((column) => (column as { name: string }).name)).toEqual([
      "article_id",
      "day",
    ])
  })

  // drizzle-kit's push drops the parameters of the query it runs for a composite primary
  // key, so dev's schema push would fail on any database that already has the table.
  it("has no composite primary key", () => {
    const { tables } = init({ articles })
    expect(getTableConfig(tables[ARTICLE_VIEWS_TABLE] as never).primaryKeys).toEqual([])
  })

  it("leaves a schema without articles alone", () => {
    const before = schema({})
    expect(articleViewsAfterSchemaInit({ schema: before } as never)).toBe(before)
  })
})
