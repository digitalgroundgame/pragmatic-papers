import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import {
  type FileCoverage,
  joinShards,
  mergeCoverage,
  mergeFile,
  run,
  summarize,
  summarizeFile,
  USAGE,
} from "../../scripts/merge-coverage"

const range = (line: number, column: number, endColumn: number | null = column + 5) => ({
  start: { line, column },
  end: { line, column: endColumn },
})

const fn = (name: string, line: number, column: number) => ({
  name,
  decl: range(line, column),
  loc: range(line, 0),
  line,
})

const branch = (line: number, arms: number, type = "if") => ({
  type,
  loc: range(line, 2),
  locations: Array.from({ length: arms }, () => range(line, 2)),
  line,
})

// What the unit run (Node) recorded for a file.
const unit: FileCoverage = {
  path: "/repo/src/thing.tsx",
  statementMap: { 0: range(1, 0), 1: range(2, 2), 2: range(2, 20), 3: range(3, 2) },
  s: { 0: 1, 1: 0, 2: 0, 3: 0 },
  fnMap: { 0: fn("render", 1, 9), 1: fn("onClick", 5, 4) },
  f: { 0: 1, 1: 0 },
  branchMap: { 0: branch(2, 2), 1: branch(4, 2) },
  b: { 0: [1, 0], 1: [0, 0] },
}

// The same file from the story run (Chromium): its columns are shifted, its ends don't
// always map, and it has a statement the unit map doesn't.
const stories: FileCoverage = {
  path: "/repo/src/thing.tsx",
  statementMap: {
    0: range(1, 0),
    1: range(2, 0, null),
    2: range(2, 18),
    3: range(9, 0),
  },
  s: { 0: 1, 1: 0, 2: 3, 3: 7 },
  fnMap: { 0: fn("render", 1, 7), 1: fn("onClick", 5, 2) },
  f: { 0: 2, 1: 4 },
  branchMap: { 0: branch(2, 2), 1: branch(4, 3) },
  b: { 0: [0, 5], 1: [1, 1, 1] },
}

describe("mergeFile", () => {
  const merged = mergeFile(unit, stories)

  it("keeps the unit map and adds the stories' hits by line and order", () => {
    expect(merged.statementMap).toBe(unit.statementMap)
    expect(merged.s).toEqual({ 0: 2, 1: 0, 2: 3, 3: 0 })
    expect(merged.f).toEqual({ 0: 3, 1: 4 })
  })

  it("only adds a branch's arms when both have the same number", () => {
    expect(merged.b).toEqual({ 0: [1, 5], 1: [0, 0] })
  })

  it("leaves the unit coverage it started from alone", () => {
    expect(unit.s[2]).toBe(0)
    expect(unit.b[0]).toEqual([1, 0])
  })
})

// A compiled client component, modeled on MediaCarousel's slide captions:
//
//   50  ({ images }) => (
//   51    <div>
//   52      {images.map((image) => (
//   53        <Caption caption={image.caption} />
//   54      ))}
//   55    </div>
//   56  )
//   57  const onKey = (e) => {
//   58    if (e.key === "Escape") close()
//   59  }
//   60  const label = open ? "Close" : "Open"
//
// The unit run's map (Node, React Compiler) splits it into pieces of the compiled output, none
// of which ran; the story run's (Chromium) has a statement per source statement, and ends its
// spans early.
const compiled: FileCoverage = {
  path: "/repo/src/captions.tsx",
  statementMap: {
    0: { start: { line: 51, column: 2 }, end: { line: 56, column: null } },
    1: range(52, 5, 6),
    2: range(52, 6, 25),
    3: range(52, 25, null),
    4: { start: { line: 54, column: 6 }, end: { line: 52, column: 17 } },
    5: range(55, 4, null),
    6: range(57, 2, null),
    7: range(58, 4, null),
    8: range(58, 28, null),
    9: range(60, 2, null),
    10: range(60, 23, 30),
    11: range(60, 33, 39),
  },
  s: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, 0])),
  fnMap: {
    0: { name: "SlideCaptions", decl: range(50, 0, 2), loc: range(50, 2, null), line: 50 },
    1: { name: "_temp", decl: range(50, 2, 3), loc: range(50, 2, null), line: 50 },
    2: { name: "(anonymous_2)", decl: range(52, 17, 25), loc: range(52, 25, null), line: 52 },
    3: { name: "onKey", decl: range(57, 8, 13), loc: range(57, 16, null), line: 57 },
  },
  f: { 0: 0, 1: 0, 2: 0, 3: 0 },
  branchMap: {
    0: {
      type: "cond-expr",
      loc: range(60, 16, 40),
      locations: [range(60, 23, 30), range(60, 33, 39)],
      line: 60,
    },
    1: {
      type: "cond-expr",
      loc: range(60, 18, 40),
      locations: [range(60, 23, 30), range(60, 33, 39)],
      line: 60,
    },
  },
  b: { 0: [0, 0], 1: [0, 0] },
}

const captionStories: FileCoverage = {
  path: "/repo/src/captions.tsx",
  statementMap: {
    0: { start: { line: 51, column: 2 }, end: { line: 54, column: null } },
    1: { start: { line: 53, column: 6 }, end: { line: 54, column: null } },
    2: { start: { line: 57, column: 2 }, end: { line: 59, column: null } },
    3: range(58, 4, null),
    4: range(60, 2, null),
  },
  s: { 0: 5, 1: 30, 2: 5, 3: 0, 4: 5 },
  fnMap: {
    0: { name: "SlideCaptions", decl: range(50, 0, 1), loc: range(51, 2, null), line: 50 },
    1: { name: "(anonymous_1)", decl: range(52, 17, 25), loc: range(53, 6, null), line: 52 },
    2: {
      name: "onKey",
      decl: range(57, 8, 13),
      loc: { start: { line: 57, column: 16 }, end: { line: 59, column: null } },
      line: 57,
    },
  },
  f: { 0: 5, 1: 30, 2: 0 },
  branchMap: {
    0: {
      type: "if",
      loc: range(58, 4, null),
      locations: [range(58, 4, null), { start: {}, end: {} } as never],
      line: 58,
    },
    1: {
      type: "cond-expr",
      loc: range(60, 16, 40),
      locations: [range(60, 23, 30), range(60, 33, 39)],
      line: 60,
    },
  },
  b: { 0: [0, 0], 1: [5, 0] },
}

describe("mergeFile with maps that split the code differently", () => {
  const merged = mergeFile(compiled, captionStories)

  it("credits each statement with the innermost span of the stories that holds it", () => {
    // Line 52 holds no story statement, but the JSX around the map callback ran.
    expect(merged.s).toMatchObject({ 0: 5, 1: 5, 2: 5, 3: 5 })
    // The callback's own body did, 30 times.
    expect(merged.s[4]).toBe(30)
  })

  it("stretches a story span that ends early to the unit entry that starts with it", () => {
    // Line 55 is past the end of every story span; the unit statement at 51:2 reaches it.
    expect(merged.s[5]).toBe(5)
  })

  it("leaves code in a function or branch arm that didn't run uncovered", () => {
    // onKey never ran: its declaration did, its body didn't.
    expect(merged.s).toMatchObject({ 6: 5, 7: 0, 8: 0 })
    // The ternary's first arm ran and its second didn't.
    expect(merged.s).toMatchObject({ 9: 5, 10: 5, 11: 0 })
    expect(summarizeFile(merged).lines).toMatchObject({ total: 7, covered: 6 })
  })

  it("matches a function to the nearest one declared on its line", () => {
    expect(merged.f).toEqual({ 0: 5, 1: 5, 2: 30, 3: 0 })
  })

  it("matches a branch to the nearest one of its kind starting on its line", () => {
    expect(merged.b).toEqual({ 0: [5, 0], 1: [5, 0] })
  })

  it("never treats an `if`'s first arm or an implicit `else` as a span", () => {
    // Without its body's statement, only the `if`'s arms could hold 58:28.
    const { 3: _, ...statementMap } = captionStories.statementMap
    const ran: FileCoverage = { ...captionStories, statementMap, b: { 0: [3, 3], 1: [5, 0] } }
    expect(mergeFile(compiled, ran).s[8]).toBe(0)
    // Nor can the `else`, which has no location, hold a statement past every span.
    const outside: FileCoverage = {
      ...compiled,
      statementMap: { ...compiled.statementMap, 12: range(70, 2, null) },
      s: { ...compiled.s, 12: 0 },
    }
    expect(mergeFile(outside, ran).s[12]).toBe(0)
  })
})

describe("mergeCoverage", () => {
  it("drops files only the stories saw", () => {
    const merged = mergeCoverage(
      { [unit.path]: unit },
      { [unit.path]: stories, "/repo/scripts/other.ts": stories },
    )
    expect(Object.keys(merged)).toEqual([unit.path])
  })

  it("adds the hits of every other run onto the unit map", () => {
    // The integration run (Node, no React Compiler) reached line 3 and the branch on line 4,
    // which neither the unit tests nor the stories did.
    const integration: FileCoverage = {
      ...unit,
      statementMap: { 0: range(1, 0), 1: range(3, 2) },
      s: { 0: 1, 1: 2 },
      fnMap: { 0: fn("render", 1, 9), 1: fn("onClick", 5, 4) },
      f: { 0: 0, 1: 1 },
      branchMap: { 0: branch(4, 2) },
      b: { 0: [1, 0] },
    }
    const merged = mergeCoverage(
      { [unit.path]: unit },
      { [unit.path]: stories },
      { [unit.path]: integration },
    )[unit.path]!
    expect(merged.s).toEqual({ 0: 3, 1: 0, 2: 3, 3: 2 })
    expect(merged.f).toEqual({ 0: 3, 1: 5 })
    // The integration run's only branch starts on line 4, the unit map's second.
    expect(merged.b).toEqual({ 0: [1, 5], 1: [1, 0] })
  })
})

describe("joinShards", () => {
  // The other half of the unit run: the same transform, so the same entries, with its own hits.
  const otherShard: FileCoverage = {
    ...unit,
    s: { 0: 2, 1: 4, 2: 0, 3: 0 },
    f: { 0: 2, 1: 1 },
    b: { 0: [0, 3], 1: [0, 0] },
  }

  it("adds up the hits of entries both shards list", () => {
    const joined = joinShards({ "/repo/a.tsx": unit }, { "/repo/a.tsx": otherShard })[
      "/repo/a.tsx"
    ]!
    expect(joined.statementMap).toEqual(unit.statementMap)
    expect(joined.s).toEqual({ 0: 3, 1: 4, 2: 0, 3: 0 })
    expect(joined.f).toEqual({ 0: 3, 1: 1 })
    expect(joined.b).toEqual({ 0: [1, 3], 1: [0, 0] })
  })

  it("keeps an entry only one shard lists, whichever shard comes first", () => {
    // A shard that loaded the file through a second transform lists extra entries.
    const twice: FileCoverage = {
      ...otherShard,
      statementMap: { ...unit.statementMap, 4: range(7, 0, null) },
      s: { ...otherShard.s, 4: 6 },
      fnMap: { ...unit.fnMap, 2: fn("onKey", 7, 2) },
      f: { ...otherShard.f, 2: 6 },
      branchMap: { ...unit.branchMap, 2: branch(2, 3) },
      b: { ...otherShard.b, 2: [1, 0, 0] },
    }
    const forward = joinShards({ "/repo/a.tsx": unit }, { "/repo/a.tsx": twice })
    const backward = joinShards({ "/repo/a.tsx": twice }, { "/repo/a.tsx": unit })
    expect(forward["/repo/a.tsx"]!.s).toEqual({ 0: 3, 1: 4, 2: 0, 3: 0, 4: 6 })
    expect(forward["/repo/a.tsx"]!.f).toEqual({ 0: 3, 1: 1, 2: 6 })
    // Same line as the first branch, but three arms: a different branch.
    expect(forward["/repo/a.tsx"]!.b).toEqual({ 0: [1, 3], 1: [0, 0], 2: [1, 0, 0] })
    expect(summarize(backward)).toEqual(summarize(forward))
  })

  it("keeps a file only one shard lists, and leaves its inputs alone", () => {
    const first = { "/repo/a.tsx": unit }
    const joined = joinShards(first, { "/repo/a.tsx": otherShard, "/repo/b.tsx": otherShard })
    expect(Object.keys(joined)).toEqual(["/repo/a.tsx", "/repo/b.tsx"])
    expect(unit.s).toEqual({ 0: 1, 1: 0, 2: 0, 3: 0 })
    expect(otherShard.s).toEqual({ 0: 2, 1: 4, 2: 0, 3: 0 })
  })
})

describe("run", () => {
  const dir = mkdtempSync(join(tmpdir(), "merge-coverage-"))
  afterAll(() => rmSync(dir, { recursive: true }))
  const write = (name: string, fc: FileCoverage) => {
    writeFileSync(join(dir, name), JSON.stringify({ [fc.path]: fc }))
    return join(dir, name)
  }
  const otherShard: FileCoverage = { ...unit, s: { 0: 2, 1: 4, 2: 0, 3: 0 } }

  it("joins the --unit= shards, then adds the other runs, and writes both files", () => {
    const line = run([
      join(dir, "out"),
      write("unit-1.json", unit),
      `--unit=${write("unit-2.json", otherShard)}`,
      write("stories.json", stories),
    ])
    const read = (name: string) => JSON.parse(readFileSync(join(dir, "out", name), "utf-8"))
    // Both shards' hits, then the stories' by line: 3 on the second statement of line 2.
    expect(read("coverage-final.json")[unit.path].s).toEqual({ 0: 4, 1: 4, 2: 3, 3: 0 })
    expect(read("coverage-summary.json").total.statements).toEqual({
      total: 4,
      covered: 3,
      skipped: 0,
      pct: 75,
    })
    expect(line).toMatch(/^Merged coverage: lines [\d.]+%, statements 75%/)
  })

  it("explains itself without an out dir and a unit file", () => {
    expect(() => run([join(dir, "out")])).toThrow(USAGE)
  })

  it("runs as a command", () => {
    const out = execFileSync(process.execPath, [
      resolve(import.meta.dirname, "../../scripts/merge-coverage.ts"),
      join(dir, "out-2"),
      write("unit.json", unit),
    ])
    expect(String(out)).toMatch(/^Merged coverage: /)
  })
})

describe("summarizeFile", () => {
  it("counts lines by the statements that start on them, as istanbul does", () => {
    expect(summarizeFile(mergeFile(unit, stories))).toEqual({
      lines: { total: 3, covered: 2, skipped: 0, pct: 66.66 },
      statements: { total: 4, covered: 2, skipped: 0, pct: 50 },
      functions: { total: 2, covered: 2, skipped: 0, pct: 100 },
      branches: { total: 4, covered: 2, skipped: 0, pct: 50 },
    })
  })

  it("reports a file with nothing to cover as 100%", () => {
    const empty = { ...unit, statementMap: {}, s: {}, fnMap: {}, f: {}, branchMap: {}, b: {} }
    expect(summarizeFile(empty).lines).toEqual({ total: 0, covered: 0, skipped: 0, pct: 100 })
  })
})

describe("summarize", () => {
  it("adds every file into the total", () => {
    const summary = summarize({ "/repo/a.ts": unit, "/repo/b.ts": unit })
    expect(Object.keys(summary)).toEqual(["total", "/repo/a.ts", "/repo/b.ts"])
    expect(summary.total!.functions).toEqual({ total: 4, covered: 2, skipped: 0, pct: 50 })
  })
})
