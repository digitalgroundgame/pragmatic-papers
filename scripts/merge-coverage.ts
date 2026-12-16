// Merges the story and integration tests' coverage into the unit tests' for CI's coverage
// report.
//
// Each run instruments the same files through its own transform: the unit tests in Node with
// the React Compiler, the integration tests in Node without it, the stories in Chromium.
// Their maps disagree on columns and ends, so istanbul's merge, which keys entries by their
// whole location, lists most of them twice. They can disagree on the entries themselves too:
// the Chromium map of a compiled component has a statement per source statement, the Node map
// one per piece of the compiled output. So the unit map is the authority, and the other runs
// can only mark more of its entries covered:
//
// - Where both maps have the same number of entries starting on a line, they pair in order.
// - Otherwise a statement takes the hits of the innermost statement, function or branch arm
//   of the other run that holds its start, the way V8 counts a node by its innermost block.
//   A function or branch takes those of the other run's nearest one starting on its line.
//
// CI runs the unit tests as shards, which share a transform, so their maps are joined as
// istanbul would (`joinShards`) into the unit map one run would have written.
//
// Usage: node scripts/merge-coverage.ts <out-dir> <unit coverage-final.json> [--unit=<another shard's>...] [<other coverage-final.json>...]
// Writes coverage-final.json and coverage-summary.json to <out-dir>.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { isMain } from "./is-main.ts"

interface Position {
  line: number
  column: number | null
}

interface Range {
  start: Position
  end: Position
}

export interface FileCoverage {
  path: string
  statementMap: Record<string, Range>
  s: Record<string, number>
  fnMap: Record<string, { name: string; decl: Range; loc: Range; line: number }>
  f: Record<string, number>
  branchMap: Record<string, { type: string; loc: Range; locations: Range[]; line: number }>
  b: Record<string, number[]>
  [key: string]: unknown
}

export type CoverageMap = Record<string, FileCoverage>

interface Metric {
  total: number
  covered: number
  skipped: number
  pct: number
}

interface FileSummary {
  lines: Metric
  statements: Metric
  functions: Metric
  branches: Metric
}

type Pos = [line: number, column: number]

const startOf = (r: Range): Pos => [r.start.line, r.start.column ?? 0]
// A null end column means the end of its line.
const endOf = (r: Range): Pos => [r.end.line, r.end.column ?? Infinity]
const before = (a: Pos, b: Pos) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])

interface Region {
  start: Pos
  end: Pos
  hits: number
}

/** Every well-formed span a file's coverage counts, with its hits. */
function spans(fc: FileCoverage): [Range, number][] {
  const out: [Range, number][] = []
  const push = (r: Range, hits: number | undefined) => {
    // An implicit `else` has no location.
    if (typeof r.start.line !== "number" || typeof r.end.line !== "number") return
    if (!before(endOf(r), startOf(r))) out.push([r, hits ?? 0])
  }
  for (const [id, r] of Object.entries(fc.statementMap)) push(r, fc.s[id])
  for (const [id, fn] of Object.entries(fc.fnMap)) push(fn.loc, fc.f[id])
  for (const [id, br] of Object.entries(fc.branchMap)) {
    br.locations.forEach((arm, i) => {
      const same =
        arm.start.line === br.loc.start.line &&
        arm.start.column === br.loc.start.column &&
        arm.end.line === br.loc.end.line &&
        arm.end.column === br.loc.end.column
      if (!same) push(arm, fc.b[id]?.[i])
    })
  }
  return out
}

/**
 * The spans the other run counted: its statements, function bodies and branch arms. An `if`'s
 * first arm spans the whole statement, so arms that repeat their branch's span are left out.
 * Chromium's source maps often end a span early, so one that starts where a base entry starts
 * reaches at least as far as that entry.
 */
function regions(fc: FileCoverage, base: FileCoverage): Region[] {
  const baseEnds = new Map<string, Pos>()
  for (const [r] of spans(base)) {
    const key = startOf(r).join(":")
    const end = endOf(r)
    const known = baseEnds.get(key)
    if (!known || before(known, end)) baseEnds.set(key, end)
  }
  return spans(fc).map(([r, hits]) => {
    const start = startOf(r)
    const baseEnd = baseEnds.get(start.join(":"))
    const end = baseEnd && before(endOf(r), baseEnd) ? baseEnd : endOf(r)
    return { start, end, hits }
  })
}

/** The hits of the innermost region holding `pos`, as V8 counts a node by its innermost block. */
function hitsAt(candidates: Region[], pos: Pos): number | undefined {
  let best: Region | undefined
  for (const region of candidates) {
    if (before(pos, region.start) || before(region.end, pos)) continue
    if (
      !best ||
      before(best.start, region.start) ||
      (best.start[0] === region.start[0] &&
        best.start[1] === region.start[1] &&
        before(region.end, best.end))
    ) {
      best = region
    }
  }
  return best?.hits
}

/** Groups entry ids by start line, in id order. */
function byLine<E>(map: Record<string, E>, lineOf: (entry: E) => number): Map<number, string[]> {
  const lines = new Map<number, string[]>()
  for (const id of Object.keys(map).sort((a, b) => Number(a) - Number(b))) {
    const line = lineOf(map[id]!)
    lines.set(line, [...(lines.get(line) ?? []), id])
  }
  return lines
}

/**
 * Pairs each base entry with the other run's entry on the same line in the same place, when
 * both have the same number of entries on that line. Returns the base ids left unpaired.
 */
function addHitsByLine<E, H>(
  base: { map: Record<string, E>; hits: Record<string, H> },
  extra: { map: Record<string, E>; hits: Record<string, H> },
  lineOf: (entry: E) => number,
  add: (a: H, b: H, baseEntry: E, extraEntry: E) => H,
): string[] {
  const extraLines = byLine(extra.map, lineOf)
  const unpaired: string[] = []
  for (const [line, ids] of byLine(base.map, lineOf)) {
    const extraIds = extraLines.get(line)
    if (extraIds?.length !== ids.length) {
      unpaired.push(...ids)
      continue
    }
    ids.forEach((id, i) => {
      const extraId = extraIds[i]!
      base.hits[id] = add(base.hits[id]!, extra.hits[extraId]!, base.map[id]!, extra.map[extraId]!)
    })
  }
  return unpaired
}

/** The other run's entry starting on the same line nearest to `range`'s start. */
function nearestOnLine<E>(
  range: Range,
  map: Record<string, E>,
  rangeOf: (entry: E) => Range,
  accept: (entry: E) => boolean = () => true,
): string | undefined {
  let nearest: [id: string, distance: number] | undefined
  for (const [id, entry] of Object.entries(map)) {
    const { start } = rangeOf(entry)
    if (start.line !== range.start.line || !accept(entry)) continue
    const distance = Math.abs((start.column ?? 0) - (range.start.column ?? 0))
    if (!nearest || distance < nearest[1]) nearest = [id, distance]
  }
  return nearest?.[0]
}

export function mergeFile(base: FileCoverage, extra: FileCoverage): FileCoverage {
  const merged: FileCoverage = {
    ...base,
    s: { ...base.s },
    f: { ...base.f },
    b: Object.fromEntries(Object.entries(base.b).map(([id, arms]) => [id, [...arms]])),
  }
  const sum = (a: number, b: number) => a + b
  const extraRegions = regions(extra, base)

  const statements = addHitsByLine(
    { map: merged.statementMap, hits: merged.s },
    { map: extra.statementMap, hits: extra.s },
    (r) => r.start.line,
    sum,
  )
  for (const id of statements) {
    merged.s[id]! += hitsAt(extraRegions, startOf(merged.statementMap[id]!)) ?? 0
  }

  const functions = addHitsByLine(
    { map: merged.fnMap, hits: merged.f },
    { map: extra.fnMap, hits: extra.f },
    (fn) => fn.decl.start.line,
    sum,
  )
  // Otherwise a function takes the hits of the other run's function declared nearest to it on
  // its line.
  for (const id of functions) {
    const extraId = nearestOnLine(merged.fnMap[id]!.decl, extra.fnMap, (fn) => fn.decl)
    if (extraId !== undefined) merged.f[id]! += extra.f[extraId] ?? 0
  }

  // A branch only takes the arms of one of the same kind with the same number of them.
  const sameKind = (a: FileCoverage["branchMap"][string], b: FileCoverage["branchMap"][string]) =>
    a.type === b.type && a.locations.length === b.locations.length
  const branches = addHitsByLine(
    { map: merged.branchMap, hits: merged.b },
    { map: extra.branchMap, hits: extra.b },
    (br) => br.loc.start.line,
    (a, b, baseBranch, extraBranch) =>
      sameKind(baseBranch, extraBranch) ? a.map((n, i) => n + (b[i] ?? 0)) : a,
  )
  for (const id of branches) {
    const branch = merged.branchMap[id]!
    const extraId = nearestOnLine(
      branch.loc,
      extra.branchMap,
      (br) => br.loc,
      (br) => sameKind(branch, br),
    )
    if (extraId === undefined) continue
    merged.b[id] = merged.b[id]!.map((n, i) => n + (extra.b[extraId]?.[i] ?? 0))
  }
  return merged
}

export function mergeCoverage(base: CoverageMap, ...extras: CoverageMap[]): CoverageMap {
  const merged: CoverageMap = { ...base }
  for (const extra of extras) {
    for (const [path, fc] of Object.entries(extra)) {
      if (merged[path]) merged[path] = mergeFile(merged[path], fc)
    }
  }
  return merged
}

const at = (r: Range) => `${r.start.line}:${r.start.column}-${r.end.line}:${r.end.column}`

/** Adds `extra`'s entries to `base`'s in place: hits onto the entry at the same place, the rest appended. */
function joinEntries<E, H>(
  base: { map: Record<string, E>; hits: Record<string, H> },
  extra: { map: Record<string, E>; hits: Record<string, H> },
  keyOf: (entry: E, hits: H) => string,
  add: (a: H, b: H) => H,
): void {
  const ids = new Map(Object.entries(base.map).map(([id, e]) => [keyOf(e, base.hits[id]!), id]))
  let next = Math.max(-1, ...Object.keys(base.map).map(Number)) + 1
  for (const [extraId, entry] of Object.entries(extra.map)) {
    const hits = extra.hits[extraId]!
    const id = ids.get(keyOf(entry, hits))
    if (id === undefined) {
      base.map[next] = entry
      base.hits[next] = hits
      next++
    } else {
      base.hits[id] = add(base.hits[id]!, hits)
    }
  }
}

function joinFile(a: FileCoverage, b: FileCoverage): FileCoverage {
  const joined: FileCoverage = {
    ...a,
    statementMap: { ...a.statementMap },
    s: { ...a.s },
    fnMap: { ...a.fnMap },
    f: { ...a.f },
    branchMap: { ...a.branchMap },
    b: Object.fromEntries(Object.entries(a.b).map(([id, arms]) => [id, [...arms]])),
  }
  const sum = (x: number, y: number) => x + y
  joinEntries(
    { map: joined.statementMap, hits: joined.s },
    { map: b.statementMap, hits: b.s },
    at,
    sum,
  )
  joinEntries(
    { map: joined.fnMap, hits: joined.f },
    { map: b.fnMap, hits: b.f },
    (fn) => `${fn.name}@${at(fn.decl)}@${at(fn.loc)}`,
    sum,
  )
  joinEntries(
    { map: joined.branchMap, hits: joined.b },
    { map: b.branchMap, hits: b.b },
    (br, arms) => `${br.type}@${at(br.loc)}#${arms.length}`,
    (x, y) => x.map((n, i) => n + y[i]!),
  )
  return joined
}

/**
 * One coverage map for a run that was split into shards: every file's entries from every
 * shard, with the hits of entries at the same place added up. The result doesn't depend on
 * the shards' order.
 */
export function joinShards(...shards: CoverageMap[]): CoverageMap {
  const joined: CoverageMap = {}
  for (const shard of shards) {
    for (const [path, fc] of Object.entries(shard)) {
      joined[path] = joined[path] ? joinFile(joined[path], fc) : fc
    }
  }
  return joined
}

const metric = (covered: number, total: number): Metric => ({
  total,
  covered,
  skipped: 0,
  // istanbul's rounding, and 100% for a file with nothing to cover
  pct: total === 0 ? 100 : Math.floor((1e5 * covered) / total / 10) / 100,
})

const count = (values: number[]) => metric(values.filter((n) => n > 0).length, values.length)

/** The per-file numbers istanbul's json-summary reporter writes. */
export function summarizeFile(fc: FileCoverage): FileSummary {
  // A line is coverable when a statement starts on it, and covered when any such one ran.
  const lineHits = new Map<number, number>()
  for (const [id, r] of Object.entries(fc.statementMap)) {
    lineHits.set(r.start.line, Math.max(lineHits.get(r.start.line) ?? 0, fc.s[id] ?? 0))
  }
  return {
    lines: count([...lineHits.values()]),
    statements: count(Object.values(fc.s)),
    functions: count(Object.values(fc.f)),
    branches: count(Object.values(fc.b).flat()),
  }
}

export function summarize(map: CoverageMap): Record<string, FileSummary> {
  const files = Object.fromEntries(
    Object.entries(map).map(([path, fc]) => [path, summarizeFile(fc)]),
  )
  const total = {} as FileSummary
  for (const key of ["lines", "statements", "functions", "branches"] as const) {
    let covered = 0
    let all = 0
    for (const summary of Object.values(files)) {
      covered += summary[key].covered
      all += summary[key].total
    }
    total[key] = metric(covered, all)
  }
  return { total, ...files }
}

export const USAGE =
  "Usage: merge-coverage.ts <out-dir> <unit.json> [--unit=<shard.json>...] [other.json...]"

/** The command: writes the merged map and its summary to the out dir, and returns the line to print. */
export function run(args: string[]): string {
  const [outDir, basePath, ...rest] = args
  if (!outDir || !basePath) throw new Error(USAGE)
  const SHARD = "--unit="
  const shardPaths = rest
    .filter((arg) => arg.startsWith(SHARD))
    .map((arg) => arg.slice(SHARD.length))
  const otherPaths = rest.filter((arg) => !arg.startsWith(SHARD))
  const read = (path: string) => JSON.parse(readFileSync(path, "utf8")) as CoverageMap
  const unit = joinShards(read(basePath), ...shardPaths.map(read))
  const merged = mergeCoverage(unit, ...otherPaths.map(read))
  const summary = summarize(merged)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, "coverage-final.json"), JSON.stringify(merged))
  writeFileSync(join(outDir, "coverage-summary.json"), JSON.stringify(summary))
  const { lines, statements, functions, branches } = summary.total!
  return `Merged coverage: lines ${lines.pct}%, statements ${statements.pct}%, functions ${functions.pct}%, branches ${branches.pct}%`
}

if (isMain(import.meta.url)) {
  try {
    process.stdout.write(`${run(process.argv.slice(2))}\n`)
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
