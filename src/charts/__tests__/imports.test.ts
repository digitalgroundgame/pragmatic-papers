import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(import.meta.dirname, "..")
const ALLOWED = /^@\/(charts|components|utilities)\/|^@\/hooks\/use-mobile$|^@\/payload-types$/

const files = readdirSync(ROOT, { recursive: true, encoding: "utf8" }).filter(
  (file) => /\.tsx?$/.test(file) && !/__tests__|\.stories\./.test(file),
)

/** Every module a file names in an import, an export or a dynamic import. */
const importsOf = (source: string): string[] =>
  [...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]!)

describe("chart code", () => {
  it("imports nothing of the site's beyond components, utilities and types", () => {
    expect(files).toContain(path.join("choropleth", "InteractiveMapClient.tsx"))
    const outside = files.flatMap((file) =>
      importsOf(readFileSync(path.join(ROOT, file), "utf8"))
        .filter((name) =>
          name.startsWith(".")
            ? path.relative(ROOT, path.resolve(ROOT, path.dirname(file), name)).startsWith("..")
            : name.startsWith("@/") && !ALLOWED.test(name),
        )
        .map((name) => `${file}: ${name}`),
    )
    expect(outside).toEqual([])
  })
})
