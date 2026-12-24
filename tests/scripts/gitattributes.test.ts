import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const ROOT = fileURLToPath(new URL("../../", import.meta.url))

const generated = (path: string) =>
  execFileSync("git", ["check-attr", "linguist-generated", "--", path], {
    cwd: ROOT,
    encoding: "utf8",
  }).trim()

describe("linguist-generated", () => {
  it("collapses a migration's schema snapshot in PR diffs", () => {
    expect(generated("src/migrations/20250101_000000_example.json")).toMatch(/: set$/)
  })

  it.each(["src/migrations/20250101_000000_example.ts", "src/migrations/index.ts"])(
    "leaves %s open for review",
    (path) => {
      expect(generated(path)).toMatch(/: unspecified$/)
    },
  )
})
