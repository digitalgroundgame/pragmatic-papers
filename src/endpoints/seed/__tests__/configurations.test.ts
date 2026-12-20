import { readFile } from "node:fs/promises"

import { describe, expect, it } from "vitest"

import { listDocFiles } from "@/plugins/docs/repoDocFiles"

import { SEED_LOGINS, SEEDED_PAGES } from "../configurations"

// Docs with a Reading section whose feature the seed doesn't show yet. Seed an example and
// list it in SEEDED_PAGES, then take the doc off this list.
const NOT_SEEDED_YET = ["community/achievements", "community/sign-in", "site/ticker"]

const docs = await listDocFiles()
const docPaths = new Set(docs.map((doc) => doc.urlPath))
const readerDocs = (
  await Promise.all(
    docs.map(async (doc) =>
      /^## Reading$/m.test(await readFile(doc.file, "utf8")) ? doc.urlPath : null,
    ),
  )
).filter((path): path is string => path !== null)
const illustrated = new Set(SEEDED_PAGES.flatMap((page) => page.docs))

describe("SEEDED_PAGES", () => {
  it("names each page once, and lists a path once per viewer", () => {
    const names = SEEDED_PAGES.map((page) => page.name)
    const paths = SEEDED_PAGES.map((page) => `${page.path} as ${page.as ?? "reader"}`)
    expect(new Set(names).size).toBe(names.length)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it("gives site paths", () => {
    for (const page of SEEDED_PAGES) expect(page.path).toMatch(/^\/[a-z0-9/-]*$/)
  })

  it("names only help docs that exist", () => {
    const missing = SEEDED_PAGES.flatMap((page) => page.docs).filter((doc) => !docPaths.has(doc))
    expect(missing).toEqual([])
  })

  it("shows every feature a reader sees in the help docs", () => {
    const unseeded = readerDocs.filter((doc) => !illustrated.has(doc))
    expect(unseeded.sort()).toEqual([...NOT_SEEDED_YET].sort())
  })

  it("keeps the not-seeded list to docs that exist", () => {
    expect(NOT_SEEDED_YET.filter((doc) => !docPaths.has(doc))).toEqual([])
  })

  it("offers every login in the verify skill's --as table", async () => {
    const skill = await readFile(".claude/skills/verify/SKILL.md", "utf8")
    const rows = [...skill.matchAll(/^\| `([a-z0-9]+)`\s+\|/gm)].map((m) => m[1])
    expect(rows).toEqual([...SEED_LOGINS])
  })
})
