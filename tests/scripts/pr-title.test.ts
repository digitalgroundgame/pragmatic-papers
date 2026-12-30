import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import { main, titleProblem, TYPES } from "../../scripts/pr-title"
import { releaseLevel } from "../../scripts/release-train"

describe("titleProblem", () => {
  it.each([
    "fix: escape titles in the feed",
    "feat(comments): collapse long threads",
    "refactor(pages)!: remove the Feed list block",
    "feat!: drop the old sitemap paths",
    "Chore(deps): bump the sentry group across 1 directory with 2 updates",
    "chore(deps-dev): bump vitest from 4.1.0 to 4.1.2",
  ])("accepts %s", (title) => {
    expect(titleProblem(title)).toBeUndefined()
  })

  it.each(TYPES)("accepts the %s type", (type) => {
    expect(titleProblem(`${type}: something`)).toBeUndefined()
  })

  it("accepts the release train's bump and a hotfix's back-merge", () => {
    expect(titleProblem("Bump package.json to v2.12.0")).toBeUndefined()
    expect(titleProblem("Back-merge v2.11.1 into dev")).toBeUndefined()
  })

  it("accepts the title GitHub's Revert button writes", () => {
    expect(titleProblem('Revert "feat(comments): collapse long threads"')).toBeUndefined()
    expect(titleProblem("Revert the comments change")).toContain("doesn't start with a type")
    expect(titleProblem('Revert ""')).toBeDefined()
  })

  it.each([
    ["Update AGENTS.md", "doesn't start with a type"],
    ["Fix the feed", "doesn't start with a type"],
    ["feature: add comments", '"feature" isn\'t one of the types'],
    ["wip: comments", '"wip" isn\'t one of the types'],
    ["fix:", "nothing after the colon"],
    ["fix(feed):   ", "nothing after the colon"],
    ["fix:escape titles", "nothing after the colon"],
    ["Back-merge main into dev", "doesn't start with a type"],
  ])("rejects %s", (title, reason) => {
    expect(titleProblem(title)).toContain(reason)
  })

  it("accepts only titles the release train levels as written", () => {
    const level = (subject: string) => releaseLevel([{ sha: "a", date: "", subject }])
    expect(titleProblem("feat(comments): collapse long threads")).toBeUndefined()
    expect(level("feat(comments): collapse long threads")).toBe("minor")
    expect(level("Add comment collapsing")).toBe("patch")
    expect(titleProblem("Add comment collapsing")).toBeDefined()
  })
})

describe("main", () => {
  it("passes a good title", () => {
    const lines: string[] = []
    expect(main("fix: escape titles", (line) => lines.push(line))).toBe(0)
    expect(lines.join("\n")).not.toContain("::error")
  })

  it("fails a bad title with an annotation naming it", () => {
    const lines: string[] = []
    expect(main("Update things", (line) => lines.push(line))).toBe(1)
    expect(lines[0]).toMatch(/^::error title=PR title::"Update things"/)
  })

  it("fails without a title", () => {
    expect(main(undefined, vi.fn())).toBe(1)
    expect(main("", vi.fn())).toBe(1)
  })
})

describe("pr-title.yml", () => {
  const workflow = readFileSync(
    path.resolve(import.meta.dirname, "../../.github/workflows/pr-title.yml"),
    "utf8",
  )

  it("hands the title to the script through the environment, never the command line", () => {
    expect(workflow).toContain("PR_TITLE: ${{ github.event.pull_request.title }}")
    const run = workflow.split("\n").filter((line) => /^\s+(- )?run:/.test(line))
    expect(run.join("\n")).not.toContain("${{")
    expect(workflow).toMatch(/^ +run: node scripts\/pr-title\.ts$/m)
  })

  it("checks out the whole scripts folder, so whatever the check imports is there", () => {
    expect(workflow).toMatch(/sparse-checkout: \|\n\s+scripts\n/)
  })

  it("runs again when the title is edited or the PR is retargeted", () => {
    expect(workflow).toMatch(/types: \[.*\bedited\b.*\]/)
  })

  it("never cancels a run, which would block the PR when an edit and a push arrive together", () => {
    expect(workflow).not.toMatch(/^\s*concurrency:/m)
  })
})
