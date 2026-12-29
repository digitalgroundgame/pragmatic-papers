import { readdirSync } from "node:fs"
import path from "node:path"

import { expect, it } from "vitest"

const SRC = path.resolve(__dirname, "..")

// Macs and Windows ignore case, so there `./Foo` can import `foo.ts` when both exist.
it("has no two modules in a folder whose names differ only in case", () => {
  const seen = new Map<string, string>()
  const clashes: string[][] = []
  for (const file of readdirSync(SRC, { recursive: true, encoding: "utf8" })) {
    // Nothing imports a test.
    if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue
    const name = file.replace(/\.tsx?$/, "")
    const other = seen.get(name.toLowerCase())
    if (other && other !== name) clashes.push([other, name])
    seen.set(name.toLowerCase(), name)
  }
  expect(clashes).toEqual([])
})
