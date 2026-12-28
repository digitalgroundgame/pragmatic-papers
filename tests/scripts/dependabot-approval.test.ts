import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import {
  type Commit,
  commitProblem,
  dismissedApproval,
  lockedPackages,
  type Review,
  run,
  sameChange,
  type TimelineEvent,
  queuedAt,
} from "../../scripts/dependabot-approval"
import { fakeOctokit } from "./octokit"

const REPO = "digitalgroundgame/pragmatic-papers"
const APPROVED = "a".repeat(40)
const APPROVED_BASE = "b".repeat(40)
const HEAD = "c".repeat(40)
const HEAD_BASE = "d".repeat(40)

const lockfile = (...packages: string[]) =>
  [
    "lockfileVersion: '9.0'",
    "",
    "packages:",
    "",
    ...packages.flatMap((name) => [
      `  ${name}:`,
      `    resolution: {integrity: sha512-${name}}`,
      "    engines: {node: '>=18'}",
      "",
    ]),
    "snapshots:",
    "",
    "  ignored@1.0.0: {}",
    "",
  ].join("\n")

const patch = (from: string, to: string, at = 10) =>
  `@@ -${at},3 +${at},3 @@\n   "a": "1",\n-    "postcss": "${from}",\n+    "postcss": "${to}",\n   "b": "1",`

const commit = (parent: string, packagePatch = patch("^8.5.32", "^8.5.35")): Commit => ({
  author: { login: "dependabot[bot]" },
  committer: { login: "web-flow" },
  parents: [{ sha: parent }],
  commit: { verification: { verified: true } },
  files: [
    { filename: "package.json", status: "modified", patch: packagePatch },
    { filename: "pnpm-lock.yaml", status: "modified" },
  ],
})

const review = (over: Partial<Review> = {}): Review => ({
  id: 1,
  state: "DISMISSED",
  commit_id: APPROVED,
  user: { login: "tadjh", type: "User" },
  ...over,
})

const dismissal: TimelineEvent = {
  event: "review_dismissed",
  actor: { login: "dependabot[bot]" },
  dismissed_review: { review_id: 1, state: "approved", dismissal_commit_id: HEAD },
}

const AT = "2026-12-23T06:43:13Z"
const by = (event: string, login = "tadjh"): TimelineEvent => ({
  event,
  created_at: AT,
  actor: { login },
})
const PUSH = by("head_ref_force_pushed", "dependabot[bot]")
const DROPPED = by("removed_from_merge_queue", "github-merge-queue[bot]")
const QUEUED = [by("auto_merge_enabled"), by("added_to_merge_queue"), DROPPED, dismissal, PUSH]

interface World {
  author: string
  head: string
  autoMerge: object | null
  reviews: Review[]
  timeline: TimelineEvent[]
  commits: Record<string, Commit>
  lockfiles: Record<string, string>
  acknowledged: Record<string, string>
  /** Branches of failed merge queue runs. */
  failedRuns: string[]
}

const world = (over: Partial<World> = {}): World => ({
  author: "dependabot[bot]",
  head: HEAD,
  autoMerge: null,
  reviews: [review()],
  timeline: QUEUED,
  commits: { [APPROVED]: commit(APPROVED_BASE), [HEAD]: commit(HEAD_BASE) },
  lockfiles: {
    [APPROVED_BASE]: lockfile("postcss@8.5.32"),
    [APPROVED]: lockfile("postcss@8.5.35"),
    [HEAD_BASE]: lockfile("postcss@8.5.32", "shadcn@4.24.1"),
    [HEAD]: lockfile("postcss@8.5.35", "shadcn@4.24.1"),
  },
  acknowledged: { [APPROVED]: "github-actions[bot]" },
  failedRuns: ["gh-readonly-queue/dev/pr-71-abc"],
  ...over,
})

/** Runs the carry step against a fake GitHub; returns what it wrote. */
async function carry(state: World) {
  const statuses: { sha: string; body: unknown }[] = []
  const outputs: Record<string, string> = {}
  const logs: string[] = []
  const github = fakeOctokit(async (raw, init) => {
    const url = new URL(raw)
    const path = decodeURIComponent(url.pathname).replace(`/repos/${REPO}`, "")
    const sha = path.split("/")[2] ?? ""
    if (init.method === "POST" && path.startsWith("/statuses/")) {
      statuses.push({ sha, body: JSON.parse(String(init.body)) })
      return Response.json({})
    }
    if (path === "/pulls")
      return Response.json([
        {
          number: 7,
          node_id: "PR_7",
          user: { login: state.author },
          head: { sha: state.head },
          auto_merge: state.autoMerge,
        },
      ])
    if (path === "/actions/runs") {
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        event: "merge_group",
        status: "failure",
        created: `>=${AT}`,
      })
      return Response.json({
        total_count: state.failedRuns.length,
        workflow_runs: state.failedRuns.map((head_branch) => ({ head_branch })),
      })
    }
    if (path === "/pulls/7/reviews") return Response.json(state.reviews)
    if (path === "/issues/7/timeline") return Response.json(state.timeline)
    if (path.endsWith("/statuses")) {
      const creator = state.acknowledged[sha]
      return Response.json(
        creator
          ? [{ context: "Review acknowledged", state: "success", creator: { login: creator } }]
          : [],
      )
    }
    if (path.startsWith("/commits/")) return Response.json(state.commits[sha])
    if (path === "/contents/pnpm-lock.yaml")
      return new Response(state.lockfiles[url.searchParams.get("ref")!], {
        headers: { "content-type": "application/vnd.github.raw+json; charset=utf-8" },
      })
    throw new Error(`Unexpected request: ${init.method} ${path}`)
  })
  await run({
    github,
    env: { GITHUB_REPOSITORY: REPO, STEP: "carry", HEAD_SHA: HEAD, HEAD_BRANCH: "dependabot/x" },
    log: (message) => logs.push(message),
    setOutput: (name, value) => (outputs[name] = value),
  })
  return { statuses, outputs, log: logs.join("\n") }
}

describe("carrying an approval over a rebase", () => {
  it("acknowledges the rebased commit and asks for it to be queued again", async () => {
    const { statuses, outputs } = await carry(world())
    expect(statuses).toEqual([
      {
        sha: HEAD,
        body: {
          state: "success",
          context: "Review acknowledged",
          description: "Approved by tadjh on aaaaaaa; rebased since",
        },
      },
    ])
    expect(outputs).toEqual({ queue: "PR_7" })
  })

  it("keeps the approval of a PR nobody queued, without queueing it", async () => {
    const { statuses, outputs } = await carry(world({ timeline: [dismissal, PUSH] }))
    expect(statuses).toHaveLength(1)
    expect(outputs).toEqual({})
  })

  it("keeps the approval but doesn't queue a PR whose checks failed in the queue", async () => {
    const { statuses, outputs, log } = await carry(
      world({ failedRuns: ["gh-readonly-queue/dev/pr-7-abc"] }),
    )
    expect(statuses).toHaveLength(1)
    expect(outputs).toEqual({})
    expect(log).toContain("failed its checks in the merge queue")
  })

  it("doesn't ask for auto-merge that is still on", async () => {
    expect((await carry(world({ autoMerge: {} }))).outputs).toEqual({})
  })

  it("doesn't acknowledge twice, but still queues", async () => {
    const acknowledged = { [APPROVED]: "github-actions[bot]", [HEAD]: "github-actions[bot]" }
    const { statuses, outputs } = await carry(world({ acknowledged }))
    expect(statuses).toEqual([])
    expect(outputs).toEqual({ queue: "PR_7" })
  })

  it.each<[string, Partial<World>, string]>([
    ["a person's PR", { author: "tadjh" }, "No open Dependabot PR"],
    ["a newer push", { head: "e".repeat(40) }, "moved on"],
    ["no approval", { reviews: [] }, "no approval was dismissed"],
    ["an approval the gate never recorded", { acknowledged: {} }, "never got"],
    ["a status someone else wrote", { acknowledged: { [APPROVED]: "mallory" } }, "never got"],
    [
      "a different version",
      {
        commits: {
          [APPROVED]: commit(APPROVED_BASE),
          [HEAD]: commit(HEAD_BASE, patch("^8.5.32", "^8.5.36")),
        },
      },
      "the update itself changed",
    ],
    [
      "a commit that isn't Dependabot's",
      {
        commits: {
          [APPROVED]: commit(APPROVED_BASE),
          [HEAD]: { ...commit(HEAD_BASE), author: { login: "tadjh" } },
        },
      },
      "isn't Dependabot's",
    ],
    [
      "a package released since the approval",
      {
        lockfiles: {
          ...world().lockfiles,
          [HEAD]: lockfile("postcss@8.5.35", "shadcn@4.24.1", "nanoid@6.0.1"),
        },
      },
      "didn't cover: nanoid@6.0.1",
    ],
    [
      "the same version with another integrity",
      {
        lockfiles: {
          ...world().lockfiles,
          [HEAD]: lockfile("postcss@8.5.35", "shadcn@4.24.1").replace(
            "sha512-postcss@8.5.35",
            "sha512-other",
          ),
        },
      },
      "didn't cover: postcss@8.5.35",
    ],
  ])("leaves %s alone", async (_, over, reason) => {
    const { statuses, outputs, log } = await carry(world(over))
    expect(statuses).toEqual([])
    expect(outputs).toEqual({})
    expect(log).toContain(reason)
  })
})

describe("dismissedApproval", () => {
  it("finds the approval a push dismissed", () => {
    expect(dismissedApproval([review()], [dismissal])).toMatchObject({ commit_id: APPROVED })
  })

  it.each<[string, Review[], TimelineEvent[]]>([
    ["a person dismissed it", [review()], [{ ...dismissal, actor: { login: "tadjh" } }]],
    [
      "it was dismissed without a push",
      [review()],
      [{ ...dismissal, dismissed_review: { review_id: 1, state: "approved" } }],
    ],
    [
      "the dismissed review asked for changes",
      [review()],
      [
        {
          ...dismissal,
          dismissed_review: {
            review_id: 1,
            state: "changes_requested",
            dismissal_commit_id: HEAD,
          },
        },
      ],
    ],
    [
      "someone asked for changes",
      [review({ id: 2, state: "CHANGES_REQUESTED" }), review()],
      [dismissal],
    ],
    [
      "a newer approval is on the head",
      [review(), review({ id: 2, state: "APPROVED" })],
      [dismissal],
    ],
    ["a bot approved", [review({ user: { login: "x[bot]", type: "Bot" } })], [dismissal]],
  ])("finds none when %s", (_, reviews, timeline) => {
    expect(dismissedApproval(reviews, timeline)).toBeUndefined()
  })

  it("ignores a comment left after the approval", () => {
    expect(
      dismissedApproval([review(), review({ id: 2, state: "COMMENTED" })], [dismissal])?.id,
    ).toBe(1)
  })
})

describe("commitProblem", () => {
  it.each<[string, Partial<Commit>]>([
    ["isn't Dependabot's", { committer: { login: "tadjh" } }],
    ["isn't signed", { commit: { verification: { verified: false } } }],
    ["is a merge", { parents: [{ sha: "1" }, { sha: "2" }] }],
  ])("says a commit %s", (problem, over) => {
    expect(commitProblem({ ...commit(HEAD_BASE), ...over })).toBe(problem)
  })
})

describe("sameChange", () => {
  const files = commit(HEAD_BASE).files!

  it("ignores where the lines sit and what the lockfile does", () => {
    expect(sameChange(files, [{ ...files[0]!, patch: patch("^8.5.32", "^8.5.35", 40) }])).toBe(true)
  })

  it("refuses another file, a missing patch and a lockfile-only change", () => {
    const extra = { filename: "src/x.ts", status: "modified", patch: "@@\n+evil()" }
    expect(sameChange(files, [...files, extra])).toBe(false)
    const cut = [{ filename: "package.json", status: "modified" }]
    expect(sameChange(cut, cut)).toBe(false)
    expect(sameChange([files[1]!], [files[1]!])).toBe(false)
  })
})

describe("lockedPackages", () => {
  it("reads every package in this repo's lockfile", () => {
    const text = readFileSync(resolve(__dirname, "../../pnpm-lock.yaml"), "utf8")
    expect(lockedPackages(text).size).toBe(text.match(/^ {4}resolution: /gm)!.length)
  })

  it("throws on a lockfile it can't read", () => {
    expect(() => lockedPackages("lockfileVersion: '9.0'\n")).toThrow("no packages section")
    expect(() => lockedPackages("packages:\n\n  a@1.0.0:\n    engines: {}\n")).toThrow("a@1.0.0")
  })
})

describe("queuedAt", () => {
  const app = "release-app[bot]"
  it.each<[string, boolean, TimelineEvent[]]>([
    ["the queue dropped it before the rebase", true, QUEUED],
    [
      "this workflow queued it, and it was rebased again",
      true,
      [...QUEUED, by("auto_merge_enabled", app), DROPPED, PUSH],
    ],
    ["it was never queued", false, [PUSH]],
    [
      "a person took it out",
      false,
      [by("added_to_merge_queue"), by("removed_from_merge_queue"), PUSH],
    ],
    [
      "a person turned auto-merge off",
      false,
      [by("auto_merge_enabled"), by("auto_merge_disabled"), PUSH],
    ],
    [
      "the queue dropped it after the rebase",
      false,
      [...QUEUED, by("added_to_merge_queue", app), DROPPED],
    ],
  ])("%s: %s", (_, expected, timeline) => {
    expect(queuedAt(timeline)).toBe(expected ? AT : undefined)
  })
})

describe("queueing again", () => {
  async function queue(refuseAutoMerge: boolean) {
    const mutations: string[] = []
    const github = fakeOctokit(async (_url, init) => {
      const { query, variables } = JSON.parse(String(init.body)) as {
        query: string
        variables: { id: string }
      }
      const name = /\{ (\w+)\(/.exec(query)![1]!
      mutations.push(`${name} ${variables.id}`)
      return Response.json(
        refuseAutoMerge && name === "enablePullRequestAutoMerge"
          ? { errors: [{ message: "Pull request is in clean status" }] }
          : { data: {} },
      )
    })
    await run({ github, env: { STEP: "queue", PULL_ID: "PR_7" }, log: () => undefined })
    return mutations
  }

  it("turns auto-merge on", async () => {
    expect(await queue(false)).toEqual(["enablePullRequestAutoMerge PR_7"])
  })

  it("queues a PR whose checks have already passed", async () => {
    expect(await queue(true)).toEqual([
      "enablePullRequestAutoMerge PR_7",
      "enqueuePullRequest PR_7",
    ])
  })
})
