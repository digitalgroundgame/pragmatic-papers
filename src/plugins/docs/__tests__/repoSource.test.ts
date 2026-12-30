import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { repoSource } from "../repoSource"

describe("repoSource", () => {
  let dir: string
  const doc = (title: string) => `---\ntitle: ${title}\nsummary: S.\npublishedAt: 2026-12-27\n---\n`

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "docs-"))
    await mkdir(path.join(dir, "site"))
    await writeFile(path.join(dir, "site.md"), doc("Site"))
    await writeFile(path.join(dir, "site", "ticker.md"), doc("Ticker"))
  })

  afterAll(() => rm(dir, { recursive: true, force: true }))

  it("reads a doc's Markdown wherever in the tree it is", async () => {
    expect(await repoSource("ticker", dir)).toBe(doc("Ticker"))
  })

  it("is null for a slug the repo doesn't have, or with no docs folder", async () => {
    expect(await repoSource("missing", dir)).toBeNull()
    expect(await repoSource("ticker", path.join(dir, "nowhere"))).toBeNull()
  })
})
