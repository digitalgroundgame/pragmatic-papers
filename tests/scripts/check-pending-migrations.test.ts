import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { pendingStorages } from "../../scripts/check-pending-migrations.mjs"

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

const CLEAN = "No schema changes detected"

describe("pendingStorages", () => {
  it("checks the migrated database with uploads on disk and in S3", () => {
    const create = vi.fn((_env: Record<string, string | undefined>) => CLEAN)
    expect(pendingStorages({ DATABASE_URI: "postgres://test" }, create)).toEqual([])
    expect(create.mock.calls.map(([env]) => [env.DATABASE_URI, env.USE_LOCAL_STORAGE])).toEqual([
      ["postgres://test", "true"],
      ["postgres://test", "false"],
    ])
  })

  it("reports a column that only the S3 plugin adds", () => {
    const create = (env: Record<string, string | undefined>) =>
      env.USE_LOCAL_STORAGE === "true" ? CLEAN : "Migration created"
    expect(pendingStorages({}, create)).toEqual(["in S3"])
  })

  it("still checks S3 after finding a change on disk", () => {
    expect(pendingStorages({}, () => "Migration created")).toEqual(["on disk", "in S3"])
  })
})
