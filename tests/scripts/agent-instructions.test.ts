import { execFileSync } from "node:child_process"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(__dirname, "../..")
const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter(Boolean)

describe("agent instructions", () => {
  it("has no CLAUDE.md, which would stop Claude Code reading every AGENTS.md", () => {
    expect(tracked.filter((file) => /(^|\/)CLAUDE(\.local)?\.md$/.test(file))).toEqual([])
  })
})
