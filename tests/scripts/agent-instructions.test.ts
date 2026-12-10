import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(__dirname, "../..")
const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .filter(Boolean)
const folders = tracked
  .filter((file) => /(^|\/)AGENTS\.md$/.test(file))
  .map((file) => path.dirname(file))

describe("agent instructions", () => {
  it.each(folders)("%s has a CLAUDE.md that imports its AGENTS.md", (folder) => {
    const file = path.join(folder, "CLAUDE.md")
    expect(tracked).toContain(path.normalize(file))
    expect(readFileSync(path.join(ROOT, file), "utf8").trim()).toBe("@AGENTS.md")
  })
})
