/**
 * Keeps a person's approval on a Dependabot PR when Dependabot rebases it. Run by
 * .github/workflows/dependabot-approval.yml through actions/github-script, which hands it
 * an authenticated Octokit (`github`):
 *
 *   await run({ github, env: process.env, log: core.info, setOutput: core.setOutput })
 *
 * Dependabot's PRs all change pnpm-lock.yaml, so merging one puts the others in conflict.
 * Dependabot rebases those within minutes, but "Review acknowledged" belongs to one commit
 * and the merge queue has dropped the PR, so each would need approving and queueing again.
 *
 * STEP=carry records "Review acknowledged" on the new head when all of these hold:
 *
 * - The PR and both commits (the approved one and the head) are Dependabot's own, each a
 *   single commit signed by GitHub.
 * - The latest review is an approval that the push dismissed, not a person, and the
 *   approved commit has the "Review acknowledged" status review-approval.yml records.
 * - Outside the lockfile, both commits change the same lines of the same files.
 * - The new lockfile adds no package (name, version and integrity) that the approved one
 *   didn't, so an indirect dependency released since then needs a new approval.
 *
 * It also outputs the PR's node ID as `queue` if it was queued, nobody took it
 * out and its checks didn't fail there;
 * STEP=queue, given that as PULL_ID, turns auto-merge back on. That step needs the release App's token: the queue's checks don't start for a PR the
 * workflow's own token queued. The status needs the workflow's own token, the only one the
 * ruleset accepts it from.
 *
 * `carry` reads GITHUB_REPOSITORY, HEAD_SHA and HEAD_BRANCH.
 */
import type { Octokit } from "@octokit/rest"

const ACK = "Review acknowledged"
const DEPENDABOT = "dependabot[bot]"
const QUEUE = "github-merge-queue[bot]"
const LOCKFILE = "pnpm-lock.yaml"

export interface CommitFile {
  filename: string
  status: string
  patch?: string
}

export interface Commit {
  author: { login?: string } | null
  committer: { login?: string } | null
  parents: { sha: string }[]
  commit: { verification?: { verified: boolean } }
  files?: CommitFile[]
}

export interface Review {
  id: number
  state: string
  commit_id: string | null
  user: { login: string; type: string } | null
}

export interface TimelineEvent {
  event?: string
  created_at?: string
  actor?: { login: string } | null
  dismissed_review?: { review_id: number; state: string; dismissal_commit_id?: string }
}

export interface Deps {
  github: Octokit
  env: Record<string, string | undefined>
  log: (message: string) => void
  setOutput?: (name: string, value: string) => void
}

/** Why the commit isn't Dependabot's alone, or undefined when it is. */
export function commitProblem(commit: Commit): string | undefined {
  if (commit.author?.login !== DEPENDABOT || commit.committer?.login !== "web-flow")
    return "isn't Dependabot's"
  if (!commit.commit.verification?.verified) return "isn't signed"
  if (commit.parents.length !== 1) return "is a merge"
  return undefined
}

/** The approval the last push dismissed, unless a later review or a person overrode it. */
export function dismissedApproval(
  reviews: Review[],
  timeline: TimelineEvent[],
): Review | undefined {
  const decisive = reviews.filter(
    (review) => review.user?.type === "User" && !["COMMENTED", "PENDING"].includes(review.state),
  )
  if (decisive.some((review) => review.state === "CHANGES_REQUESTED")) return undefined
  const latest = decisive.at(-1)
  if (latest?.state !== "DISMISSED") return undefined
  const byPush = timeline.some(
    ({ event, actor, dismissed_review: dismissed }) =>
      event === "review_dismissed" &&
      actor?.login === DEPENDABOT &&
      dismissed?.review_id === latest.id &&
      dismissed.state === "approved" &&
      Boolean(dismissed.dismissal_commit_id),
  )
  return byPush ? latest : undefined
}

/** The lines each file but the lockfile changes, or undefined when GitHub left a patch out. */
function changedLines(files: CommitFile[]): string | undefined {
  const others = files.filter((file) => file.filename !== LOCKFILE)
  if (!others.length || others.some((file) => file.status !== "modified" || !file.patch))
    return undefined
  return JSON.stringify(
    others
      .map((file) => [file.filename, file.patch!.split("\n").filter((line) => /^[-+]/.test(line))])
      .sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)),
  )
}

export function sameChange(approved: CommitFile[], head: CommitFile[]): boolean {
  const lines = changedLines(approved)
  return lines !== undefined && lines === changedLines(head)
}

/** Each package a pnpm lockfile holds, as its key and resolution. */
export function lockedPackages(lockfile: string): Set<string> {
  const section = /^packages:\n([\s\S]*?)(?=^\S|(?![\s\S]))/m.exec(lockfile)?.[1]
  if (!section) throw new Error(`${LOCKFILE} has no packages section`)
  const packages = new Set<string>()
  for (const entry of section.split(/^(?= {2}\S)/m).filter((text) => text.trim())) {
    const match = /^ {2}(\S.*):\n {4}resolution: (\{.*\})$/m.exec(entry)
    if (!match) throw new Error(`Can't read this ${LOCKFILE} entry: ${entry.split("\n")[0]}`)
    packages.add(`${match[1]} ${match[2]}`)
  }
  return packages
}

/**
 * When the PR last joined the queue, if it was on its way in as Dependabot pushed: nothing
 * but the queue itself took it out, and nothing has touched it since that push.
 */
export function queuedAt(timeline: TimelineEvent[]): string | undefined {
  let queued: string | undefined
  let touched = false
  for (const { event, actor, created_at } of timeline) {
    if (event === "head_ref_force_pushed") touched = false
    else if (event === "auto_merge_enabled" || event === "added_to_merge_queue") {
      queued = created_at
      touched = true
    } else if (event === "auto_merge_disabled") {
      queued = undefined
      touched = true
    } else if (event === "removed_from_merge_queue") {
      if (actor?.login !== QUEUE) queued = undefined
      touched = true
    }
  }
  return touched ? undefined : queued
}

function api({ github, env }: Deps) {
  const [owner = "", repo = ""] = (env.GITHUB_REPOSITORY ?? "").split("/")
  const at = { owner, repo }
  const { actions, issues, pulls, repos } = github.rest
  return {
    openPull: async (branch: string) =>
      (await pulls.list({ ...at, head: `${owner}:${branch}`, base: "dev", state: "open" })).data[0],
    commit: async (ref: string) => (await repos.getCommit({ ...at, ref })).data as Commit,
    reviews: async (pull_number: number) =>
      (await github.paginate(pulls.listReviews, {
        ...at,
        pull_number,
        per_page: 100,
      })) as Review[],
    timeline: async (issue_number: number) =>
      (await github.paginate(issues.listEventsForTimeline, {
        ...at,
        issue_number,
        per_page: 100,
      })) as TimelineEvent[],
    /** The newest status is first, so this is the one that counts. */
    acknowledged: async (ref: string) => {
      const statuses = await github.paginate(repos.listCommitStatusesForRef, {
        ...at,
        ref,
        per_page: 100,
      })
      const latest = statuses.find((status) => status.context === ACK)
      return latest?.state === "success" && latest.creator?.login === "github-actions[bot]"
    },
    acknowledge: (sha: string, description: string) =>
      repos.createCommitStatus({ ...at, sha, state: "success", context: ACK, description }),
    /**
     * Whether the PR's checks failed in the queue since `since`. The timeline doesn't say why
     * the queue dropped a PR, but one dropped for a conflict has no failed run on its branch.
     */
    failedInQueue: async (pull: number, since: string) => {
      const { data } = await actions.listWorkflowRunsForRepo({
        ...at,
        event: "merge_group",
        status: "failure",
        created: `>=${since}`,
        per_page: 100,
      })
      return data.workflow_runs.some((run) =>
        run.head_branch?.startsWith(`gh-readonly-queue/dev/pr-${pull}-`),
      )
    },
    lockfile: async (ref: string) =>
      (
        await repos.getContent({
          ...at,
          path: LOCKFILE,
          ref,
          mediaType: { format: "raw" },
        })
      ).data as unknown as string,
  }
}

type Api = ReturnType<typeof api>

const without = (all: Set<string>, seen: Set<string>): Set<string> =>
  new Set([...all].filter((entry) => !seen.has(entry)))

async function addedPackages(gh: Api, sha: string, commit: Commit): Promise<Set<string>> {
  if (!commit.files?.some((file) => file.filename === LOCKFILE)) return new Set()
  const [before, after] = await Promise.all([gh.lockfile(commit.parents[0]!.sha), gh.lockfile(sha)])
  return without(lockedPackages(after), lockedPackages(before))
}

/** The approval that still covers `headSha`, or why none does. */
export async function carriedApproval(
  gh: Api,
  pull: number,
  headSha: string,
): Promise<{ approval: Review } | { reason: string }> {
  const [reviews, timeline] = await Promise.all([gh.reviews(pull), gh.timeline(pull)])
  const approval = dismissedApproval(reviews, timeline)
  if (!approval?.commit_id) return { reason: "no approval was dismissed by a rebase" }
  const approvedSha = approval.commit_id
  if (!(await gh.acknowledged(approvedSha)))
    return { reason: `${approvedSha.slice(0, 7)} never got "${ACK}"` }

  const [approved, head] = await Promise.all([gh.commit(approvedSha), gh.commit(headSha)])
  for (const [sha, commit] of [
    [approvedSha, approved],
    [headSha, head],
  ] as const) {
    const problem = commitProblem(commit)
    if (problem) return { reason: `${sha.slice(0, 7)} ${problem}` }
  }
  if (!sameChange(approved.files ?? [], head.files ?? []))
    return { reason: "the update itself changed" }

  const [reviewed, added] = await Promise.all([
    addedPackages(gh, approvedSha, approved),
    addedPackages(gh, headSha, head),
  ])
  const unseen = [...without(added, reviewed)].map((entry) => entry.split(" ")[0])
  if (unseen.length)
    return { reason: `the lockfile adds packages the approval didn't cover: ${unseen.join(", ")}` }
  return { approval }
}

export async function carry(deps: Deps): Promise<void> {
  const { env, log } = deps
  const { HEAD_SHA: sha = "", HEAD_BRANCH: branch = "" } = env
  if (!sha || !branch) throw new Error("HEAD_SHA and HEAD_BRANCH must be set")
  const gh = api(deps)
  const pull = await gh.openPull(branch)
  if (pull?.user?.login !== DEPENDABOT) return log(`No open Dependabot PR into dev for ${branch}.`)
  if (pull.head.sha !== sha) return log(`#${pull.number} has moved on from ${sha.slice(0, 7)}.`)

  const result = await carriedApproval(gh, pull.number, sha)
  if ("reason" in result) return log(`Left #${pull.number} alone: ${result.reason}.`)

  if (!(await gh.acknowledged(sha))) {
    const { user, commit_id } = result.approval
    await gh.acknowledge(
      sha,
      `Approved by ${user!.login} on ${commit_id!.slice(0, 7)}; rebased since`,
    )
    log(`Kept ${user!.login}'s approval on #${pull.number}.`)
  }
  if (pull.auto_merge) return
  const since = queuedAt(await gh.timeline(pull.number))
  if (!since) return
  if (await gh.failedInQueue(pull.number, since))
    return log(`#${pull.number} failed its checks in the merge queue; queue it by hand.`)
  deps.setOutput?.("queue", pull.node_id)
}

/** Turns auto-merge back on for the PR `carry` named. */
export async function queue({ github, env, log }: Deps): Promise<void> {
  const id = env.PULL_ID
  if (!id) throw new Error("PULL_ID must be set")
  try {
    await github.graphql(
      `mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }`,
      { id },
    )
  } catch (error) {
    // GitHub refuses auto-merge on a PR whose checks have all passed: that one goes straight in.
    log(`Auto-merge: ${(error as Error).message}. Adding it to the queue instead.`)
    await github.graphql(
      `mutation($id: ID!) { enqueuePullRequest(input: { pullRequestId: $id }) { clientMutationId } }`,
      { id },
    )
  }
  log("Back in the merge queue once its checks pass.")
}

export const run = (deps: Deps): Promise<void> =>
  deps.env.STEP === "queue" ? queue(deps) : carry(deps)
