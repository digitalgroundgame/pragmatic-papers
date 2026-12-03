// Measures how much of the code is comments: the share of non-blank lines that hold only a
// comment, overall, for app code and for tests, and by directory. It never fails a build.
// Fewer comments that restate the code is the goal, so the share should drift down; the
// `local/no-history-comments` lint rule (lint-rules/history-comments.mjs) is what stops
// comments that tell their history.
//
//   pnpm comments [--base <git ref>] [--json <file>]
//
// Lint and TypeScript directives, generated files and migrations aren't counted. With
// `--base` it compares against that commit, read from git, so CI needs no stored baseline.
// In CI (ci.yml's Coverage job) it writes the report to the job summary and, with
// PR_NUMBER and GITHUB_TOKEN, to a dropdown in the PR's report comment (scripts/pr-report.ts).

import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { historyFindings } from "../lint-rules/history-comments.mjs"
import { blue, yellow } from "./ansi.mjs"
import { collapsible, prCommentTarget, postPrReportSection } from "./pr-report"

export interface FileCounts {
  path: string
  /** Non-blank lines. */
  lines: number
  /** Non-blank lines holding nothing but comment. */
  commentLines: number
  comments: number
  /** Phrasing the `local/no-history-comments` rule flags. */
  history: number
  /** Divider comments, like `// ─── Types ───`. */
  banners: number
}

const SOURCE = /\.(?:[cm]?[jt]s|[jt]sx)$/
const GENERATED = [
  /^src\/migrations\//,
  /(?:^|\/)payload-types\.ts$/,
  /(?:^|\/)importMap\.js$/,
  /(?:^|\/)next-env\.d\.ts$/,
]

/** Whether a tracked file is source this report counts. */
export function shouldMeasure(path: string): boolean {
  return SOURCE.test(path) && !GENERATED.some((pattern) => pattern.test(path))
}

/** Tests, stories and their fixtures: counted apart, since they explain scenarios. */
export function isTestFile(path: string): boolean {
  return /(?:^|\/)(?:__tests__|tests)\/|\.(?:test|spec|stories)\.[jt]sx?$|^src\/stories\//.test(
    path,
  )
}

/** The directory a file is reported under: `src/<area>/<feature>`, otherwise two levels. */
export function groupOf(path: string): string {
  const parts = path.split("/").slice(0, -1)
  if (parts.length === 0) return "(root)"
  return parts.slice(0, parts[0] === "src" ? 3 : 2).join("/")
}

// Comments that steer a tool rather than explain the code.
const DIRECTIVE =
  /^(?:\/\/\/|\/[/*]\s*(?:eslint|@ts-|prettier-ignore|istanbul|c8 |v8 |@vitest|@jsx|@license|webpack))/
const BANNER = /[─━═=*-]{6,}/

function scriptKind(path: string): ts.ScriptKind {
  if (/\.tsx$/.test(path)) return ts.ScriptKind.TSX
  if (/\.jsx$/.test(path)) return ts.ScriptKind.JSX
  if (/\.[cm]?js$/.test(path)) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

/** Every comment in a file, as `[start, end)` offsets, found by TypeScript's own parser. */
function commentRanges(path: string, text: string): ts.CommentRange[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, scriptKind(path))
  const ranges = new Map<number, ts.CommentRange>()
  const add = (found: ts.CommentRange[] | undefined) =>
    found?.forEach((range) => ranges.set(range.pos, range))
  const visit = (node: ts.Node): void => {
    const children = node.getChildren(file)
    if (children.length > 0) return children.forEach(visit)
    add(ts.getLeadingCommentRanges(text, node.pos))
    add(ts.getTrailingCommentRanges(text, node.end))
  }
  visit(file)
  return [...ranges.values()].sort((a, z) => a.pos - z.pos)
}

export function measureSource(path: string, text: string): FileCounts {
  const counts: FileCounts = {
    path,
    lines: 0,
    commentLines: 0,
    comments: 0,
    history: 0,
    banners: 0,
  }
  // What's left of the file once its counted comments are blanked: a line that was
  // non-blank and is now blank (or holds only a JSX expression's braces) is comment alone.
  const rest = text.split("")
  for (const range of commentRanges(path, text)) {
    const comment = text.slice(range.pos, range.end)
    if (DIRECTIVE.test(comment)) continue
    counts.comments++
    counts.history += historyFindings(comment).length
    if (BANNER.test(comment)) counts.banners++
    for (let i = range.pos; i < range.end; i++) if (rest[i] !== "\n") rest[i] = " "
  }
  const before = text.split("\n")
  const after = rest.join("").split("\n")
  before.forEach((line, i) => {
    if (line.trim() === "") return
    counts.lines++
    if (after[i] !== line && /^[\s{}]*$/.test(after[i]!)) counts.commentLines++
  })
  return counts
}

export interface Totals {
  files: number
  lines: number
  commentLines: number
  history: number
  banners: number
}

export interface Summary {
  all: Totals
  app: Totals
  tests: Totals
  groups: Map<string, Totals>
}

const emptyTotals = (): Totals => ({ files: 0, lines: 0, commentLines: 0, history: 0, banners: 0 })

function addTo(totals: Totals, file: FileCounts) {
  totals.files++
  totals.lines += file.lines
  totals.commentLines += file.commentLines
  totals.history += file.history
  totals.banners += file.banners
}

export function summarize(files: FileCounts[]): Summary {
  const summary: Summary = {
    all: emptyTotals(),
    app: emptyTotals(),
    tests: emptyTotals(),
    groups: new Map(),
  }
  for (const file of files) {
    addTo(summary.all, file)
    addTo(isTestFile(file.path) ? summary.tests : summary.app, file)
    const group = groupOf(file.path)
    if (!summary.groups.has(group)) summary.groups.set(group, emptyTotals())
    addTo(summary.groups.get(group)!, file)
  }
  return summary
}

/** Comment lines as a share of non-blank lines, in percent. */
export const share = (totals: Totals): number =>
  totals.lines === 0 ? 0 : (100 * totals.commentLines) / totals.lines

const formatShare = (totals: Totals) => `${share(totals).toFixed(1)}%`

/** A change in share, in percentage points: `−0.12 pts`, `+0.05 pts`, `±0`. */
export function formatPoints(points: number): string {
  const rounded = Math.round(points * 100) / 100
  if (rounded === 0) return "±0"
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(2)} pts`
}

/** A change in a count: `+3`, `−12`, `±0`. */
export function formatCount(change: number): string {
  if (change === 0) return "±0"
  return `${change > 0 ? "+" : "−"}${Math.abs(change)}`
}

/** The line that shows while the dropdown is closed. */
export function renderSummary(head: Summary, base: Summary | null): string {
  const now = `${formatShare(head.app)} of app code is comments`
  if (!base) return now
  return `${now} (${formatPoints(share(head.app) - share(base.app))} vs base)`
}

/** Directories listed when there's no base to compare with: the most comment lines first. */
const TOP_GROUPS = 10

export function renderReport(head: Summary, base: Summary | null): string {
  const vs = (h: Totals, b: Totals | undefined) =>
    b
      ? ` | ${formatCount(h.commentLines - b.commentLines)} | ${formatPoints(share(h) - share(b))}`
      : ""
  const header = base
    ? ["| | Comment lines | Lines | Share | Change | vs base |", "|---|--:|--:|--:|--:|--:|"]
    : ["| | Comment lines | Lines | Share |", "|---|--:|--:|--:|"]
  const row = (label: string, h: Totals, b?: Totals) =>
    `| ${label} | ${h.commentLines} | ${h.lines} | ${formatShare(h)}${base ? vs(h, b ?? emptyTotals()) : ""} |`

  const out = [
    ...header,
    row("App code and scripts", head.app, base?.app),
    row("Tests and stories", head.tests, base?.tests),
    row("**All**", head.all, base?.all),
  ]

  const changed = base
    ? [...new Set([...head.groups.keys(), ...base.groups.keys()])]
        .map((group) => ({
          group,
          h: head.groups.get(group) ?? emptyTotals(),
          b: base.groups.get(group) ?? emptyTotals(),
        }))
        .filter(({ h, b }) => h.commentLines !== b.commentLines || h.lines !== b.lines)
        .sort(
          (x, y) =>
            x.h.commentLines - x.b.commentLines - (y.h.commentLines - y.b.commentLines) ||
            x.group.localeCompare(y.group),
        )
    : []
  if (changed.length > 0) {
    out.push("", "**Directories this PR changes**", "", ...header)
    for (const { group, h, b } of changed) out.push(row(`\`${group}\``, h, b))
  } else if (!base) {
    out.push("", `**Most commented directories**`, "", ...header)
    const top = [...head.groups].sort(([, x], [, y]) => y.commentLines - x.commentLines)
    for (const [group, totals] of top.slice(0, TOP_GROUPS)) out.push(row(`\`${group}\``, totals))
  }

  out.push(
    "",
    `${head.all.banners} divider comments and ${head.all.history} history comments ` +
      "(`local/no-history-comments`). Lint and TypeScript directives, generated files and " +
      "migrations aren't counted. Informational only: `pnpm comments` shows it locally.",
  )
  return out.join("\n")
}

function git(cwd: string, args: string[], input?: string): Buffer {
  return execFileSync("git", args, {
    cwd,
    input,
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  })
}

/** The tracked files this report counts, from the working tree. */
export function readWorkingTree(cwd = "."): Map<string, string> {
  const files = new Map<string, string>()
  for (const path of git(cwd, ["ls-files", "-z"]).toString("utf8").split("\0")) {
    const file = join(cwd, path)
    if (shouldMeasure(path) && existsSync(file)) files.set(path, readFileSync(file, "utf8"))
  }
  return files
}

/** The files this report counts as they are at `ref`, read in one `git cat-file` call. */
export function readCommit(ref: string, cwd = "."): Map<string, string> {
  const paths = git(cwd, ["ls-tree", "-r", "-z", "--name-only", ref])
    .toString("utf8")
    .split("\0")
    .filter(shouldMeasure)
  const output = git(cwd, ["cat-file", "--batch"], paths.map((path) => `${ref}:${path}\n`).join(""))
  const files = new Map<string, string>()
  let offset = 0
  for (const path of paths) {
    const headerEnd = output.indexOf(10, offset)
    const header = output.subarray(offset, headerEnd).toString("utf8")
    const size = Number(header.split(" ")[2])
    if (!Number.isFinite(size)) throw new Error(`git cat-file: unexpected "${header}" for ${path}`)
    files.set(path, output.subarray(headerEnd + 1, headerEnd + 1 + size).toString("utf8"))
    offset = headerEnd + 1 + size + 1
  }
  return files
}

export const measureFiles = (files: Map<string, string>): FileCounts[] =>
  [...files].map(([path, text]) => measureSource(path, text))

function argValue(args: string[], name: string): string | undefined {
  const at = args.indexOf(name)
  return at === -1 ? undefined : args[at + 1]
}

export async function main(args = process.argv.slice(2), cwd = "."): Promise<number> {
  const baseRef = argValue(args, "--base")
  const files = measureFiles(readWorkingTree(cwd))
  const head = summarize(files)
  let base: Summary | null = null
  if (baseRef) {
    try {
      base = summarize(measureFiles(readCommit(baseRef, cwd)))
    } catch (err) {
      console.warn(
        `${yellow("⚠")} Could not read ${baseRef}, so no comparison: ${(err as Error).message}`,
      )
    }
  }

  const json = argValue(args, "--json")
  if (json) writeFileSync(json, JSON.stringify(files, null, 2) + "\n")

  for (const [label, totals] of [
    ["App code and scripts", head.app],
    ["Tests and stories", head.tests],
    ["All", head.all],
  ] as const) {
    console.warn(
      `${blue("●")} ${label.padEnd(22)} ${formatShare(totals).padStart(6)} ` +
        `(${totals.commentLines} of ${totals.lines} lines)`,
    )
  }
  if (base) console.warn(`${blue("●")} ${renderSummary(head, base)}`)
  if (head.all.history > 0) {
    console.warn(`${yellow("⚠")} ${head.all.history} history comments: run \`pnpm lint\``)
  }

  const report = renderReport(head, base)
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Comments\n\n${report}\n`)
  }
  const target = prCommentTarget()
  if (target) {
    try {
      const section = collapsible({
        title: "Comments",
        summary: renderSummary(head, base),
        body: report,
        open: false,
      })
      await postPrReportSection(target, "comments", section)
    } catch (err) {
      console.warn(`${yellow("⚠")} Could not post the PR comment: ${(err as Error).message}`)
    }
  }
  return 0
}

// Only run when invoked directly, so the helpers above can be unit-tested.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await main()
}
