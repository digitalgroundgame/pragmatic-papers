import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const ROOT = resolve(__dirname, "../..")
const WORKFLOW = ".github/workflows/pr-events.yml"
const WAITS = "Say the Claude review waits for a draft"
const ASSIGN = "Assign the author to unassigned linked issues"

const lines = () => readFileSync(join(ROOT, WORKFLOW), "utf8").split("\n")

/** Whether a workflow's `on:` names pull_request_target, in any of YAML's spellings. */
function usesPullRequestTarget(text: string): boolean {
  const triggers = (parse(text) as { on?: unknown } | null)?.on
  const events =
    typeof triggers === "string"
      ? [triggers]
      : Array.isArray(triggers)
        ? triggers
        : Object.keys((triggers as object | undefined) ?? {})
  return events.includes("pull_request_target")
}

/** The indented block under `key: <marker>` in the step named `name`. */
function stepBlock(name: string, key: "if" | "run"): string {
  const all = lines()
  const start = all.findIndex((line) => line.trim() === `- name: ${name}`)
  expect(start, `no step named "${name}" in ${WORKFLOW}`).toBeGreaterThan(-1)
  const end = all.findIndex((line, i) => i > start && line.trim().startsWith("- "))
  const keyLine = all.findIndex(
    (line, i) => i > start && (end === -1 || i < end) && line.trim().startsWith(`${key}: `),
  )
  expect(keyLine, `no ${key} in "${name}"`).toBeGreaterThan(-1)
  const indent = all[keyLine + 1]!.search(/\S/)
  const body: string[] = []
  for (const line of all.slice(keyLine + 1)) {
    if (line.trim() !== "" && line.search(/\S/) < indent) break
    body.push(line.slice(indent))
  }
  return body.join("\n").trim()
}

interface Event {
  action: string
  label?: string
  draft: boolean
  labels?: string[]
  base?: string
  sameRepo?: boolean
  bot?: boolean
}

/**
 * Evaluates a step's `if:` against an event, by turning the handful of GitHub
 * expression forms this workflow uses into JavaScript.
 */
function runs(step: string, event: Event): boolean {
  const js = stepBlock(step, "if")
    .replace(/\.labels\.\*\.name/g, ".labels.map((l) => l.name)")
    // A missing property is null in an expression, not an error.
    .replace(/\.label\.name/g, ".label?.name")
  const github = {
    event: {
      action: event.action,
      label: event.label === undefined ? undefined : { name: event.label },
      pull_request: {
        draft: event.draft,
        user: { type: event.bot ? "Bot" : "User" },
        base: { ref: event.base ?? "dev" },
        labels: (event.labels ?? []).map((name) => ({ name })),
      },
    },
  }
  const env = { SAME_REPO: String(event.sameRepo ?? true) }
  const contains = (list: unknown[], item: unknown) => list.includes(item)
  const fromJSON = (json: string) => JSON.parse(json) as unknown
  const evaluate = new Function("github", "env", "contains", "fromJSON", `return (${js})`) as (
    ...args: unknown[]
  ) => unknown
  return Boolean(evaluate(github, env, contains, fromJSON))
}

describe("pr-events.yml and the in review label", () => {
  it("says nothing when the label is added to a ready PR", () => {
    expect(runs(WAITS, { action: "labeled", label: "in review", draft: false })).toBe(false)
  })

  it("says the review waits when the label is added to a draft", () => {
    expect(runs(WAITS, { action: "labeled", label: "in review", draft: true })).toBe(true)
  })

  it("says nothing when a labelled draft is marked ready", () => {
    const event = { action: "ready_for_review", draft: false, labels: ["in review"] }
    expect(runs(WAITS, event)).toBe(false)
  })

  it("no longer starts the review itself", () => {
    expect(lines().join("\n")).not.toContain("claude-review.yml --repo")
  })

  it("says nothing on a draft's other events, or for other labels", () => {
    for (const event of [
      { action: "labeled", label: "e2e", draft: true, labels: ["in review"] },
      { action: "edited", draft: true, labels: ["in review"] },
      { action: "unlabeled", label: "in review", draft: true },
      { action: "reopened", draft: true, labels: ["in review"] },
    ]) {
      expect(runs(WAITS, event), JSON.stringify(event)).toBe(false)
    }
  })

  it("says nothing on drafts the review would never run on", () => {
    const labeled = { action: "labeled", label: "in review", draft: true }
    expect(runs(WAITS, { ...labeled, base: "main" })).toBe(false)
    expect(runs(WAITS, { ...labeled, sameRepo: false })).toBe(false)
  })

  it("comments on the PR that the review starts once it's ready", () => {
    const dir = mkdtempSync(join(tmpdir(), "pr-events-"))
    try {
      const gh = join(dir, "gh")
      writeFileSync(gh, `#!/bin/sh\nfor a in "$@"; do echo "$a"; done > "${dir}/args"\n`)
      chmodSync(gh, 0o755)
      const result = spawnSync("bash", ["-e", "-c", stepBlock(WAITS, "run")], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          PR_NUMBER: "42",
          GITHUB_REPOSITORY: "owner/repo",
        },
      })
      expect(result.status, result.stderr).toBe(0)
      expect(readFileSync(join(dir, "args"), "utf8").trim().split("\n")).toEqual([
        "pr",
        "comment",
        "42",
        "--repo",
        "owner/repo",
        "--body",
        "The Claude review starts when this PR is marked ready for review.",
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("pr-events.yml's trigger", () => {
  it("runs on pull_request", () => {
    expect(lines().join("\n")).toMatch(/^on:\n {2}pull_request:\n/m)
  })
})

describe("every workflow's triggers", () => {
  const dir = join(ROOT, ".github/workflows")
  const workflows = readdirSync(dir).filter((file) => /\.ya?ml$/.test(file))

  it("finds the workflows", () => {
    expect(workflows).toContain("pr-events.yml")
  })

  // GitHub refuses to start pull_request_target runs on a public repository
  // unless an Actions policy allows the event: every run ends in startup_failure.
  it.each(workflows)("%s doesn't run on pull_request_target", (file) => {
    expect(usesPullRequestTarget(readFileSync(join(dir, file), "utf8"))).toBe(false)
  })

  it.each([
    ["a mapping key", "on:\n  pull_request_target:\n    types: [opened]\n"],
    ["a bare key", "on:\n  pull_request_target:\n"],
    ["a quoted key", 'on:\n  "pull_request_target":\n'],
    ["a single event", "on: pull_request_target\n"],
    ["a list", "on: [push, pull_request_target]\n"],
    ["a list item", "on:\n  - push\n  - pull_request_target\n"],
  ])("catches the event written as %s", (_, text) => {
    expect(usesPullRequestTarget(text)).toBe(true)
  })

  it("allows the event's name in a comment or a step's script", () => {
    const text = [
      "# pull_request, not pull_request_target",
      "on:",
      "  pull_request: # never pull_request_target",
      "jobs:",
      "  a:",
      "    steps:",
      '      - run: echo "$EVENT" | grep pull_request_target',
      "",
    ].join("\n")
    expect(usesPullRequestTarget(text)).toBe(false)
  })
})

describe("pr-events.yml and linked issues", () => {
  it("assigns the author when this repository's PR is opened or edited", () => {
    for (const action of ["opened", "reopened", "edited", "ready_for_review"]) {
      expect(runs(ASSIGN, { action, draft: false }), action).toBe(true)
    }
  })

  it("skips fork PRs, whose token can't write, and bots", () => {
    expect(runs(ASSIGN, { action: "opened", draft: false, sameRepo: false })).toBe(false)
    expect(runs(ASSIGN, { action: "opened", draft: false, bot: true })).toBe(false)
  })

  it("skips label changes", () => {
    expect(runs(ASSIGN, { action: "labeled", label: "e2e", draft: false })).toBe(false)
  })
})

describe("pr-events.yml and the showcase sync", () => {
  it("runs the script from the same commit as the workflow", () => {
    const all = lines()
    const start = all.findIndex((line) => line.includes("- uses: actions/checkout@"))
    expect(start, `no checkout in ${WORKFLOW}`).toBeGreaterThan(-1)
    const end = all.findIndex((line, i) => i > start && line.trim().startsWith("- "))
    const step = all.slice(start, end === -1 ? undefined : end).join("\n")
    expect(step).toContain("scripts/showcase-pr.ts")
    // No `ref:` checks out the merge commit the workflow itself came from.
    expect(step).not.toMatch(/^\s*ref:/m)
  })
})
