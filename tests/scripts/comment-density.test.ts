import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest"

import type * as PrReport from "../../scripts/pr-report"

vi.mock("../../scripts/pr-report", async (importOriginal) => ({
  ...(await importOriginal<typeof PrReport>()),
  postPrReportSection: vi.fn(),
}))

import { postPrReportSection } from "../../scripts/pr-report"

import {
  type FileCounts,
  formatCount,
  formatPoints,
  groupOf,
  isTestFile,
  main,
  measureSource,
  readCommit,
  readWorkingTree,
  renderReport,
  renderSummary,
  share,
  shouldMeasure,
  summarize,
} from "../../scripts/comment-density"

describe("measureSource", () => {
  it("counts lines that hold only a comment", () => {
    const counts = measureSource(
      "a.ts",
      [
        "// One line.",
        "",
        "/**",
        " * A block.",
        " */",
        "export const a = 1 // trailing",
        "const b = '// not a comment'",
        "const c = `${a} // nor this`",
      ].join("\n"),
    )
    expect(counts).toMatchObject({ lines: 7, commentLines: 4, comments: 3 })
  })

  it("counts a JSX comment's line, braces and all", () => {
    const counts = measureSource(
      "a.tsx",
      "export const A = () => (\n  <div>\n    {/* A note. */}\n    <p />\n  </div>\n)",
    )
    expect(counts).toMatchObject({ lines: 6, commentLines: 1, comments: 1 })
  })

  it("leaves a line of closing braces alone", () => {
    const counts = measureSource("a.ts", "function a() {\n  if (b) {\n  }\n}")
    expect(counts.commentLines).toBe(0)
  })

  it("leaves out lint and TypeScript directives", () => {
    const counts = measureSource(
      "a.ts",
      [
        "/* eslint-disable no-console */",
        "// @ts-expect-error untyped",
        '/// <reference types="node" />',
        "// prettier-ignore",
        "const a = 1",
      ].join("\n"),
    )
    expect(counts).toMatchObject({ lines: 5, commentLines: 0, comments: 0 })
  })

  it("counts history phrasing and divider comments", () => {
    const counts = measureSource(
      "a.ts",
      "// ─── Types ───────────\n// This used to run twice (#123).\nconst a = 1",
    )
    expect(counts).toMatchObject({ history: 2, banners: 1, commentLines: 2 })
  })
})

describe("which files count", () => {
  it("measures source and skips generated files", () => {
    expect(shouldMeasure("src/blocks/Code/Component.tsx")).toBe(true)
    expect(shouldMeasure("scripts/test-db.mjs")).toBe(true)
    expect(shouldMeasure("eslint.config.mjs")).toBe(true)
    expect(shouldMeasure("README.md")).toBe(false)
    expect(shouldMeasure("src/migrations/20250101_000000.ts")).toBe(false)
    expect(shouldMeasure("src/payload-types.ts")).toBe(false)
    expect(shouldMeasure("src/app/(payload)/admin/importMap.js")).toBe(false)
  })

  it("tells tests and stories apart", () => {
    expect(isTestFile("src/utilities/__tests__/truncate.test.ts")).toBe(true)
    expect(isTestFile("tests/integration/sso.test.ts")).toBe(true)
    expect(isTestFile("tests/setup/integration-env.ts")).toBe(true)
    expect(isTestFile("src/blocks/Code/Code.stories.tsx")).toBe(true)
    expect(isTestFile("src/stories/fixtures/media.ts")).toBe(true)
    expect(isTestFile("src/utilities/truncate.ts")).toBe(false)
  })

  it("groups by feature under src and two levels elsewhere", () => {
    expect(groupOf("src/plugins/sso/endpoints/links.ts")).toBe("src/plugins/sso")
    expect(groupOf("src/utilities/truncate.ts")).toBe("src/utilities")
    expect(groupOf("scripts/bundle-size.ts")).toBe("scripts")
    expect(groupOf("tests/scripts/a.test.ts")).toBe("tests/scripts")
    expect(groupOf("next.config.ts")).toBe("(root)")
  })
})

const file = (path: string, lines: number, commentLines: number): FileCounts => ({
  path,
  lines,
  commentLines,
  comments: commentLines,
  history: 0,
  banners: 0,
})

describe("summarize", () => {
  it("adds up app code, tests and each directory", () => {
    const summary = summarize([
      file("src/utilities/a.ts", 100, 20),
      file("src/utilities/__tests__/a.test.ts", 100, 5),
      file("scripts/b.ts", 50, 5),
    ])
    expect(summary.all).toMatchObject({ files: 3, lines: 250, commentLines: 30 })
    expect(share(summary.app)).toBeCloseTo(100 * (25 / 150))
    expect(share(summary.tests)).toBe(5)
    expect(summary.groups.get("src/utilities")).toMatchObject({ lines: 100, commentLines: 20 })
    expect(summary.groups.get("src/utilities/__tests__")).toMatchObject({ commentLines: 5 })
    expect(share({ files: 0, lines: 0, commentLines: 0, history: 0, banners: 0 })).toBe(0)
  })
})

describe("formatting", () => {
  it("signs changes in points and counts", () => {
    expect(formatPoints(-0.123)).toBe("−0.12 pts")
    expect(formatPoints(0.05)).toBe("+0.05 pts")
    expect(formatPoints(0.001)).toBe("±0")
    expect(formatCount(3)).toBe("+3")
    expect(formatCount(-12)).toBe("−12")
    expect(formatCount(0)).toBe("±0")
  })
})

describe("renderReport", () => {
  const base = summarize([file("src/utilities/a.ts", 100, 20), file("scripts/b.ts", 100, 10)])
  const head = summarize([file("src/utilities/a.ts", 100, 10), file("scripts/b.ts", 100, 10)])

  it("compares with the base, listing only the directories that changed", () => {
    const report = renderReport(head, base)
    expect(report).toContain("| App code and scripts | 20 | 200 | 10.0% | −10 | −5.00 pts |")
    expect(report).toContain("| `src/utilities` | 10 | 100 | 10.0% | −10 | −10.00 pts |")
    expect(report).not.toContain("`scripts`")
    expect(renderSummary(head, base)).toBe("10.0% of app code is comments (−5.00 pts vs base)")
  })

  it("lists the most commented directories without a base", () => {
    const report = renderReport(head, null)
    expect(report).toContain("**Most commented directories**")
    expect(report).toContain("| `scripts` | 10 | 100 | 10.0% |")
    expect(report).not.toContain("vs base")
    expect(renderSummary(head, null)).toBe("10.0% of app code is comments")
  })
})

describe("reading from git", () => {
  let dir: string
  let warn: MockInstance

  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" })
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "comment-density-"))
    git("init", "-q")
    git("config", "user.email", "test@example.com")
    git("config", "user.name", "Test")
    git("config", "commit.gpgsign", "false")
    write("src/a.ts", "// Ünïcode note.\nconst a = 1\n")
    write("src/payload-types.ts", "// generated\n")
    write("notes.md", "# not code\n")
    git("add", ".")
    git("commit", "-q", "-m", "base")
    write("src/a.ts", "const a = 1\n")
    write("src/b.tsx", "// New.\nexport const B = 1\n")
    git("add", "src/b.tsx")
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    vi.mocked(postPrReportSection).mockClear()
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
    warn.mockRestore()
    vi.unstubAllEnvs()
  })

  it("reads the files a commit holds", () => {
    expect([...readCommit("HEAD", dir)]).toEqual([["src/a.ts", "// Ünïcode note.\nconst a = 1\n"]])
  })

  it("reads the tracked files in the working tree", () => {
    expect([...readWorkingTree(dir)]).toEqual([
      ["src/a.ts", "const a = 1\n"],
      ["src/b.tsx", "// New.\nexport const B = 1\n"],
    ])
  })

  it("writes the comparison to the job summary and the PR's report comment", async () => {
    const summary = join(dir, "summary.md")
    vi.stubEnv("GITHUB_STEP_SUMMARY", summary)
    vi.stubEnv("GITHUB_REPOSITORY", "owner/repo")
    vi.stubEnv("GITHUB_TOKEN", "t0ken")
    vi.stubEnv("PR_NUMBER", "7")
    const json = join(dir, "counts.json")

    expect(await main(["--base", "HEAD", "--json", json], dir)).toBe(0)

    expect(readFileSync(summary, "utf8")).toContain("| `src` | 1 | 3 | 33.3% | ±0 | −16.67 pts |")
    expect(JSON.parse(readFileSync(json, "utf8"))).toHaveLength(2)
    expect(postPrReportSection).toHaveBeenCalledWith(
      { repo: "owner/repo", prNumber: 7, token: "t0ken" },
      "comments",
      expect.stringContaining("<summary><strong>Comments</strong>: 33.3% of app code"),
    )
  })

  it("reports without a comparison when the base can't be read", async () => {
    const summary = join(dir, "summary.md")
    vi.stubEnv("GITHUB_STEP_SUMMARY", summary)

    expect(await main(["--base", "0000000000000000000000000000000000000000"], dir)).toBe(0)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("so no comparison"))
    expect(readFileSync(summary, "utf8")).toContain("**Most commented directories**")
  })

  it("still succeeds when the PR comment can't be posted", async () => {
    vi.stubEnv("GITHUB_REPOSITORY", "owner/repo")
    vi.stubEnv("GITHUB_TOKEN", "t0ken")
    vi.stubEnv("PR_NUMBER", "7")
    vi.mocked(postPrReportSection).mockRejectedValueOnce(new Error("403"))

    expect(await main([], dir)).toBe(0)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Could not post the PR comment: 403"))
  })
})
