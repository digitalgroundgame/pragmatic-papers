import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { afterAll, describe, expect, it } from "vitest"

import { isMain } from "../../scripts/is-main"

const fixture = fileURLToPath(new URL("./fixtures/is-main.ts", import.meta.url))
const tsx = path.resolve("node_modules/.bin/tsx")
const run = (command: string, file: string) =>
  execFileSync(command, [file], { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } })

describe("isMain", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "is-main-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("is false for a module a test imports", () => {
    expect(isMain(import.meta.url)).toBe(false)
  })

  it("is true for the script Node was started with", () => {
    expect(run(process.execPath, fixture)).toBe("true")
  })

  it("is true for the script tsx was started with, which leaves import.meta.main unset", () => {
    expect(run(tsx, fixture)).toBe("true")
  })

  it("follows a symlink to the script", () => {
    const link = path.join(dir, "linked.ts")
    symlinkSync(fixture, link)
    expect(run(process.execPath, link)).toBe("true")
  })

  it("is false without an entry script, as in a REPL", () => {
    const argv = process.argv
    process.argv = [argv[0]!]
    try {
      expect(isMain(import.meta.url)).toBe(false)
    } finally {
      process.argv = argv
    }
  })
})
