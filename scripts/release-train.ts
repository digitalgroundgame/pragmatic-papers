/**
 * The weekly release train, run by .github/workflows/release-train.yml through
 * actions/github-script, which hands it an authenticated Octokit (no install needed):
 *
 *   TRAIN_STEP=cut       # Thursday, midnight Pacific
 *   TRAIN_STEP=land      # Friday, midnight Pacific
 *   TRAIN_STEP=promote   # Saturday morning
 *   TRAIN_STEP=merge     # Sunday, midnight Pacific
 *
 * `TRAIN_STEP=cut node scripts/release-train.ts` runs it locally, with GITHUB_TOKEN.
 *
 * A release is cut in two steps, so what reaches production has spent a few
 * days on staging first. The candidate is cut at midnight after Wednesday's
 * dev meeting, so the evening's PRs make it, and the release goes live at
 * midnight going into Sunday, leaving a day to check production before
 * Monday's articles:
 *
 *   1. Cut a candidate: open a PR into dev that bumps package.json to the next
 *      version, worked out from the commit subjects since the last candidate
 *      (a `!` makes it major, any `feat` minor, anything else a patch). That
 *      bump commit, once merged, is the candidate, and everything up to it is
 *      what the release will hold.
 *   1b. Land it: a day later, refresh the bump PR onto dev's tip (so what
 *      merged on Thursday rides along), record "Review acknowledged" on it, and
 *      turn on auto-merge, so it joins the merge queue once its checks pass.
 *      The train acknowledges only a PR whose whole diff is package.json's
 *      "version" line set to the version it cut: there is nothing else for a
 *      person to read, and a push to the branch moves its head past the
 *      acknowledged commit, back to the usual review.
 *   2. Promote it: once the candidate has been on dev for SOAK_DAYS, open a
 *      PR into main from a branch at that bump commit (not dev's tip, which
 *      has kept moving), for people to check and approve during Saturday.
 *   3. Merge it: at midnight, if a person has approved the release PR and its
 *      checks are green, merge it with a merge commit, as release PRs always
 *      have been. Merging deploys production, and release.yml tags it. If it
 *      isn't approved and green, it waits for a person to merge it.
 *
 * TRAIN_STEP picks which step a run takes: `cut`, `land`, `promote`, `merge`,
 * or `all` (the default, for running it by hand; it doesn't land), which promotes the candidate
 * that has settled and cuts the next one from what landed since. While a
 * candidate is still settling no new one is cut, so there is only ever one at
 * a time. The bump lands on dev before it reaches main, so main never holds a
 * commit dev lacks and nothing is back-merged.
 *
 * The exception is a hotfix (`pnpm hotfix`), which reaches main straight from
 * its own branch. A candidate cut before it changed the same "version" line,
 * so its release PR would conflict. Every promotion and cut is first checked
 * with a trial merge into main (`git merge-tree`): a conflicting candidate is
 * skipped as stale, its release PR closed, and nothing is cut until the
 * hotfix is back-merged into dev. The next candidate is then cut above the
 * stale one, so versions never repeat.
 *
 * Only a `!` in the subject marks a commit breaking, never `BREAKING CHANGE`
 * in its body: squash commits carry the PR description, and Dependabot's
 * quote upstream changelogs that say it about their own releases.
 *
 * The workflow runs this with a GitHub App token (or a PAT), not its own: CI
 * doesn't run on PRs the workflow's token opens, and both PRs need CI; nor
 * would a merge with the workflow's token start the deploy and tag workflows.
 * Every write goes through the API, so the bump commit is signed by GitHub.
 * DRY_RUN=true reports the plan and writes nothing.
 */
import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"

import type { Octokit } from "@octokit/rest"
import { isMain } from "./is-main.ts"

/** Subject of a candidate's bump commit, as `pnpm release` writes it too. */
export const bumpMessage = (version: string): string => `Bump package.json to v${version}`
const BUMP_RE = /^Bump package\.json to v(\d+\.\d+\.\d+)\b/
const REVERT_RE = /^revert\b/i
const TYPE_RE = /^(\w+)(?:\([^)]*\))?(!)?:/

/** Branch the promotion PR into main is opened from, at the candidate's commit. */
export const releaseBranch = (version: string): string => `release-train/v${version}`
/** Branch the bump PR into dev is opened from. */
export const bumpBranch = (version: string): string => `release-train/bump-v${version}`
const RELEASE_PREFIX = "release-train/v"
const BUMP_PREFIX = "release-train/bump-v"

const DAY_MS = 24 * 60 * 60 * 1000
/**
 * The bump lands at midnight going into Friday and is promoted Saturday
 * morning, so it has more than a day on staging; one merged by hand as late as
 * Friday morning still goes out that weekend.
 */
export const DEFAULT_SOAK_DAYS = 1

export type Step = "cut" | "land" | "promote" | "merge" | "all"
const STEPS: Step[] = ["cut", "land", "promote", "merge", "all"]

export function parseStep(value: string | undefined): Step {
  const step = value?.trim() || "all"
  if (!STEPS.includes(step as Step))
    throw new Error(`TRAIN_STEP must be one of ${STEPS.join(", ")}, not "${value}"`)
  return step as Step
}

/** A step that plans: `land` cuts as `cut` does, then lands what it cut. */
export type PlanStep = Exclude<Step, "merge" | "land">

/** The plan with the step this run doesn't take left out. */
export function forStep(plan: Plan, step: PlanStep): Plan {
  const { promote, cut, ...rest } = plan
  return {
    ...rest,
    ...(step !== "cut" && promote && { promote }),
    ...(step !== "promote" && cut && { cut }),
  }
}

// ── Versions ───────────────────────────────────────────────────────────────

export type Level = "major" | "minor" | "patch"

function parts(version: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) throw new Error(`Not a version: "${version}"`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)]
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

export function bumpVersion(version: string, level: Level): string {
  const [major, minor, patch] = parts(version)
  if (level === "major") return `${major + 1}.0.0`
  if (level === "minor") return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

/** The version a candidate's bump commit sets, or undefined for any other commit. */
export function candidateVersion(subject: string): string | undefined {
  return BUMP_RE.exec(subject)?.[1]
}

// ── Commits ────────────────────────────────────────────────────────────────

export interface Commit {
  sha: string
  /** When it landed on dev (committer date, ISO 8601). */
  date: string
  subject: string
}

/** Conventional-commit type, lowercased (Dependabot writes `Chore`), and whether it has a `!`. */
export function commitType(subject: string): { type: string; breaking: boolean } | undefined {
  const match = TYPE_RE.exec(subject)
  return match ? { type: match[1]!.toLowerCase(), breaking: match[2] === "!" } : undefined
}

export function releaseLevel(commits: Commit[]): Level {
  const types = commits.map((c) => commitType(c.subject))
  if (types.some((t) => t?.breaking)) return "major"
  if (types.some((t) => t?.type === "feat")) return "minor"
  return "patch"
}

const SECTIONS: [string, (t: ReturnType<typeof commitType>) => boolean][] = [
  ["Breaking changes", (t) => !!t?.breaking],
  ["Features", (t) => t?.type === "feat"],
  ["Fixes", (t) => t?.type === "fix"],
  ["Other changes", () => true],
]

/** Commits grouped under `###` headings, newest first. The `(#123)` in a subject links its PR. */
export function releaseNotes(commits: Commit[]): string {
  const left = [...commits]
  const sections: string[] = []
  for (const [heading, matches] of SECTIONS) {
    const taken = left.filter((c) => matches(commitType(c.subject)))
    if (taken.length === 0) continue
    for (const c of taken) left.splice(left.indexOf(c), 1)
    sections.push(`### ${heading}\n\n${taken.map((c) => `- ${c.subject}`).join("\n")}`)
  }
  return sections.join("\n\n")
}

/** Parse `git log --format=%H%x1f%cI%x1f%s`. */
export function parseLog(log: string): Commit[] {
  return log
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [sha = "", date = "", subject = ""] = line.split("\x1f")
      return { sha, date, subject }
    })
}

// ── Plan ───────────────────────────────────────────────────────────────────

export interface Candidate {
  version: string
  commit: Commit
  /** Days it has been on dev. */
  age: number
}

export interface Plan {
  /** The settled candidate to open (or refresh) the release PR for. */
  promote?: Candidate & {
    /** What the release holds, bump commits left out. */
    notes: Commit[]
    /** Reverts that landed on dev after the candidate was cut. */
    reverts: Commit[]
  }
  /** A candidate still settling; no new one is cut until it has. */
  waiting?: Candidate
  /** The newest candidate that conflicts with main (a hotfix landed after it); never promoted. */
  stale?: Candidate
  /** Dev itself conflicts with main, so nothing is cut until main is back-merged. */
  blocked?: true
  /** The next candidate to open (or refresh) the bump PR for. */
  cut?: {
    version: string
    /** The version it follows: the last candidate, or main's when there is none. */
    from: string
    level: Level
    commits: Commit[]
  }
}

/**
 * Decide what this run does from main's version and dev's first-parent
 * commits that main doesn't have, newest first. `mergesCleanly` says whether
 * a commit merges into main without conflicts.
 */
export function planTrain({
  mainVersion,
  commits,
  now,
  soakDays,
  mergesCleanly,
}: {
  mainVersion: string
  commits: Commit[]
  now: number
  soakDays: number
  mergesCleanly: (sha: string) => boolean
}): Plan {
  // A bump at or below main's version was released, or overtaken by a hotfix.
  const candidates = commits.flatMap((commit, index) => {
    const version = candidateVersion(commit.subject)
    if (!version || compareVersions(version, mainVersion) <= 0) return []
    return [
      {
        version,
        commit,
        index,
        age: (now - Date.parse(commit.date)) / DAY_MS,
        clean: mergesCleanly(commit.sha),
      },
    ]
  })
  const strip = ({ version, commit, age }: (typeof candidates)[number]): Candidate => ({
    version,
    commit,
    age,
  })
  const plan: Plan = {}

  const settled = candidates.find((c) => c.clean && c.age >= soakDays)
  if (settled) {
    plan.promote = {
      ...strip(settled),
      notes: commits.slice(settled.index).filter((c) => !candidateVersion(c.subject)),
      reverts: commits.slice(0, settled.index).filter((c) => REVERT_RE.test(c.subject)),
    }
  }

  const stale = candidates.find((c) => !c.clean)
  if (stale) plan.stale = strip(stale)

  // A stale candidate will never settle, so it holds nothing up.
  const newest = candidates[0]
  if (newest && newest !== settled && newest.clean) {
    plan.waiting = strip(newest)
    return plan
  }

  const pending = commits
    .slice(0, newest?.index ?? commits.length)
    .filter((c) => !candidateVersion(c.subject))
  if (pending.length > 0 && !mergesCleanly(pending[0]!.sha)) {
    plan.blocked = true
  } else if (pending.length > 0) {
    const from = newest?.version ?? mainVersion
    // Above a stale candidate, level by everything unreleased: its features
    // never shipped, so the next version still has to say so.
    const level = releaseLevel(
      newest && !newest.clean ? commits.filter((c) => !candidateVersion(c.subject)) : pending,
    )
    plan.cut = { version: bumpVersion(from, level), from, level, commits: pending }
  }
  return plan
}

// ── Descriptions ───────────────────────────────────────────────────────────

const short = (sha: string) => sha.slice(0, 7)
const days = (age: number) => `${Math.floor(age)} day${Math.floor(age) === 1 ? "" : "s"}`
const MARKER = "<!-- release-train -->"

export function releaseBody(promote: NonNullable<Plan["promote"]>): string {
  const { version, commit, age, notes, reverts } = promote
  const lines = [
    `Promotes the release candidate v${version} (${commit.sha}), which has been on dev and staging for ${days(age)}.`,
    "",
    `**Approve this PR to release it.** At midnight Pacific going into Sunday, the release train merges it if it's approved and its checks are green. Merging deploys production, and release.yml tags v${version}. Unapproved, it waits for a person.`,
    "",
    `To merge it yourself, use a **merge commit**. Don't squash it, and don't click "Update branch": either one leaves dev and main diverged.`,
    "",
    "If GitHub reports conflicts, a hotfix has reached main since this was opened. Don't resolve them here: back-merge the hotfix into dev, and the next run closes this PR and cuts a fresh candidate.",
  ]
  if (reverts.length > 0) {
    lines.push(
      "",
      "> [!WARNING]",
      "> These reverts landed on dev after the candidate was cut. If one undoes a change listed below, close this PR to hold the release; next Saturday's run offers a newer candidate.",
      ">",
      ...reverts.map((c) => `> - ${c.subject}`),
    )
  }
  lines.push("", "## Changes", "", releaseNotes(notes), "", MARKER)
  return lines.join("\n")
}

export function bumpBody(cut: NonNullable<Plan["cut"]>, soakDays: number): string {
  const why = {
    major: "a commit is marked breaking (`!`)",
    minor: "it adds features",
    patch: "it adds no features",
  }[cut.level]
  return [
    `Cuts v${cut.version} as the next release candidate: a ${cut.level} release after v${cut.from}, because ${why}.`,
    "",
    `**The release train merges this itself.** At midnight Pacific going into Friday it moves this bump onto dev's tip, taking in what merged since, records "Review acknowledged" (the diff is only the version), and turns on auto-merge, so it joins the merge queue once its checks pass. Merge what should ride along before then. To hold the release, close this PR.`,
    "",
    `Once this merges, the candidate settles on staging, and the first Saturday run at least ${days(soakDays)} later opens its release PR into main, which goes live at midnight going into Sunday once approved. It holds everything on dev up to this commit.`,
    "",
    `## Changes since v${cut.from}`,
    "",
    releaseNotes(cut.commits),
    "",
    MARKER,
  ].join("\n")
}

export function describePlan(plan: Plan, mainVersion: string, step: PlanStep = "all"): string {
  const lines = [`Production (main) is on v${mainVersion}.`]
  if (plan.promote) {
    lines.push(
      `- Promote v${plan.promote.version} (${short(plan.promote.commit.sha)}, on dev for ${days(plan.promote.age)}).`,
    )
  }
  if (plan.waiting) {
    lines.push(
      `- v${plan.waiting.version} (${short(plan.waiting.commit.sha)}) has been on dev for ${days(plan.waiting.age)}; it's promoted once it has settled, and nothing new is cut until then.`,
    )
  }
  if (plan.stale) {
    lines.push(
      `- v${plan.stale.version} (${short(plan.stale.commit.sha)}) conflicts with main, where a hotfix landed after it was cut; it won't be promoted.`,
    )
  }
  if (plan.blocked) {
    lines.push(
      "- dev conflicts with main: back-merge the hotfix into dev (`pnpm hotfix <version> --phase 2`). Nothing is cut until then.",
    )
  } else if (plan.cut) {
    lines.push(
      `- Cut v${plan.cut.version} (${plan.cut.level}) from ${plan.cut.commits.length} commit(s) since v${plan.cut.from}.`,
    )
  } else if (step === "promote") {
    lines.push("- Cutting is left to Thursday's run.")
  } else if (!plan.waiting) {
    lines.push("- Nothing has landed on dev since the last candidate; nothing to cut.")
  }
  if (step === "cut") lines.push("- Promoting is left to Saturday's run.")
  return lines.join("\n")
}

// ── GitHub ─────────────────────────────────────────────────────────────────

/** The workflow's env; not NodeJS.ProcessEnv, which the app's typings narrow. */
export type Env = Record<string, string | undefined>

export interface Deps {
  github: Octokit
  /** Runs git in the checkout, returning stdout. */
  git: (args: string[]) => string
  now: () => number
  log: (message: string) => void
  /** Adds to the job summary (GITHUB_STEP_SUMMARY). */
  summary: (markdown: string) => void
  /** Waits between polls while GitHub works out whether a PR can merge. */
  wait?: (ms: number) => Promise<void>
  /**
   * Signed in with the workflow's own token, the GitHub Actions identity dev's
   * "Review acknowledged" check is pinned to. Without it, `github` writes the
   * status, which the check won't count.
   */
  actions?: Octokit
}

interface Pull {
  number: number
  html_url: string
  node_id: string
  head: { ref: string; sha: string }
}

export interface ChangedFile {
  filename: string
  status: string
  patch?: string
}

interface PullDetail extends Pull {
  /** GitHub's verdict: `clean` means mergeable with every required check green. */
  mergeable_state: string
}

export interface Review {
  user: { login: string } | null
  state: string
  commit_id: string
  /** The reviewer's relationship to the repository. */
  author_association: string
}

/** Who can sign off a release: anyone else can review a public repo's PRs. */
const MAINTAINERS = ["OWNER", "MEMBER", "COLLABORATOR"]

function githubApi({ github: octokit }: Pick<Deps, "github">, repo: string) {
  const [owner = "", name = ""] = repo.split("/")
  const at = { owner, repo: name }
  const { git, issues, pulls, repos } = octokit.rest

  return {
    openPulls: async (base: string): Promise<Pull[]> =>
      (await pulls.list({ ...at, state: "open", base, per_page: 100 })).data,
    createPull: async (body: {
      title: string
      head: string
      base: string
      body: string
    }): Promise<Pull> => (await pulls.create({ ...at, ...body })).data,
    updatePull: (pr: number, body: { title: string; body: string }) =>
      pulls.update({ ...at, pull_number: pr, ...body }),
    pull: async (pr: number): Promise<PullDetail> =>
      (await pulls.get({ ...at, pull_number: pr })).data,
    /** Files changed between dev and `sha`, as a squash merge would land them. */
    changedFiles: async (base: string, sha: string): Promise<ChangedFile[]> =>
      ((await repos.compareCommitsWithBasehead({ ...at, basehead: `${base}...${sha}` })).data
        .files ?? []) as ChangedFile[],
    enableAutoMerge: (nodeId: string) =>
      octokit.graphql(
        `mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id, mergeMethod: SQUASH }) { clientMutationId } }`,
        { id: nodeId },
      ),
    reviews: async (pr: number): Promise<Review[]> =>
      (await pulls.listReviews({ ...at, pull_number: pr, per_page: 100 })).data as Review[],
    mergePull: (pr: number, sha: string) =>
      pulls.merge({ ...at, pull_number: pr, merge_method: "merge", sha }),
    closePull: async (pr: number, comment: string) => {
      await issues.createComment({ ...at, issue_number: pr, body: comment })
      await pulls.update({ ...at, pull_number: pr, state: "closed" })
    },
    /** Point a branch at a commit, creating it or force-moving it. */
    setBranch: async (branch: string, sha: string) => {
      try {
        await git.getRef({ ...at, ref: `heads/${branch}` })
      } catch (err) {
        if ((err as { status?: number }).status !== 404) throw err
        return git.createRef({ ...at, ref: `refs/heads/${branch}`, sha })
      }
      return git.updateRef({ ...at, ref: `heads/${branch}`, sha, force: true })
    },
    deleteBranch: (branch: string) =>
      git.deleteRef({ ...at, ref: `heads/${branch}` }).catch((err) => {
        // Already gone.
        if ((err as { status?: number }).status !== 422) throw err
      }),
    file: async (path: string, ref: string) =>
      String((await repos.getContent({ ...at, path, ref, mediaType: { format: "raw" } })).data),
    commit: async (sha: string) => (await git.getCommit({ ...at, commit_sha: sha })).data,
    /** Commit one changed file on top of `parent`. With no author given, GitHub signs it. */
    commitFile: async (parent: string, path: string, content: string, message: string) => {
      const base = (await git.getCommit({ ...at, commit_sha: parent })).data
      const tree = (
        await git.createTree({
          ...at,
          base_tree: base.tree.sha,
          tree: [{ path, mode: "100644", type: "blob", content }],
        })
      ).data
      return (await git.createCommit({ ...at, message, tree: tree.sha, parents: [parent] })).data
    },
  }
}

type Github = ReturnType<typeof githubApi>

/** Set `"version"` in package.json's text, leaving the rest as written. */
export function withVersion(packageJson: string, version: string): string {
  return packageJson.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`)
}

/**
 * Open the train's PR for `branch` → `base`, or refresh the one already open,
 * and close any other the train left open into `base` as superseded.
 */
async function syncPull(
  gh: Github,
  deps: Deps,
  {
    base,
    prefix,
    branch,
    title,
    body,
  }: { base: string; prefix: string; branch: string; title: string; body: string },
  moveBranch: (current: Pull | undefined) => Promise<void>,
): Promise<Pull | undefined> {
  const open = (await gh.openPulls(base)).filter((p) => p.head.ref.startsWith(prefix))
  const current = open.find((p) => p.head.ref === branch)
  await moveBranch(current)
  let pull = current
  if (pull) {
    await gh.updatePull(pull.number, { title, body })
    deps.log(`Refreshed ${pull.html_url}`)
  } else {
    pull = await gh.createPull({ title, head: branch, base, body })
    deps.log(`Opened ${pull.html_url}`)
  }
  for (const stale of open.filter((p) => p !== current)) {
    await gh.closePull(stale.number, `Superseded by #${pull.number}.`)
    await gh.deleteBranch(stale.head.ref)
    deps.log(`Closed #${stale.number} (${stale.head.ref}) as superseded.`)
  }
  return pull
}

/**
 * Whether maintainers have approved `headSha`: each one's latest verdict
 * counts, at least one approved this commit, and nobody requests changes.
 * Reviews from people without access are ignored, since anyone can review a
 * public repository's PRs.
 */
export function approvedAt(reviews: Review[], headSha: string): boolean {
  const latest = new Map<string, Review>()
  for (const review of reviews) {
    if (
      !review.user ||
      !MAINTAINERS.includes(review.author_association) ||
      !["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(review.state)
    )
      continue
    latest.set(review.user.login, review)
  }
  const verdicts = [...latest.values()]
  return (
    verdicts.some((r) => r.state === "APPROVED" && r.commit_id === headSha) &&
    !verdicts.some((r) => r.state === "CHANGES_REQUESTED")
  )
}

/** Merge the open release PR if it's approved and green; otherwise say why it waits. */
async function mergeRelease(gh: Github, deps: Deps, dryRun: boolean): Promise<void> {
  const open = (await gh.openPulls("main")).filter((p) => p.head.ref.startsWith(RELEASE_PREFIX))
  if (open.length === 0) {
    deps.log("No release PR is open; nothing to merge.")
    deps.summary("No release PR is open; nothing to merge.")
    return
  }
  for (const { number } of open) {
    // GitHub works out mergeability in the background, so a fresh read can say `unknown`.
    let pull = await gh.pull(number)
    for (let tries = 0; pull.mergeable_state === "unknown" && tries < 5; tries++) {
      await (deps.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))))(3000)
      pull = await gh.pull(number)
    }
    const approved = approvedAt(await gh.reviews(number), pull.head.sha)
    const waits = !approved
      ? "it isn't approved on its latest commit"
      : pull.mergeable_state !== "clean"
        ? `GitHub reports it as \`${pull.mergeable_state}\`, not ready to merge (checks failing or pending, or a conflict)`
        : undefined
    if (waits) {
      const message = `Not merging ${pull.html_url}: ${waits}. It waits for a person to merge it.`
      deps.log(message)
      deps.summary(`- ${message}`)
      continue
    }
    if (dryRun) {
      deps.log(`Would merge ${pull.html_url}.`)
      deps.summary(`- Would merge ${pull.html_url}.`)
      continue
    }
    await gh.mergePull(number, pull.head.sha)
    deps.log(`Merged ${pull.html_url}.`)
    deps.summary(`- Merged ${pull.html_url}.`)
  }
}

export const ACK_CHECK = "Review acknowledged"

/**
 * Whether a diff is the train's bump and nothing else: package.json alone,
 * with only its "version" line changed, to `version`.
 */
export function onlyVersionBump(files: ChangedFile[], version: string): boolean {
  const [file, ...rest] = files
  if (!file?.patch || rest.length > 0) return false
  if (file.filename !== "package.json" || file.status !== "modified") return false
  const changed = file.patch
    .split("\n")
    .filter((line) => /^[-+]/.test(line))
    .map((line) => line.replace(/\s+/g, ""))
  return (
    changed.length === 2 &&
    /^-"version":"[^"]*",?$/.test(changed[0]!) &&
    [`+"version":"${version}",`, `+"version":"${version}"`].includes(changed[1]!)
  )
}

/**
 * Acknowledge the bump PR's review on its head and turn on auto-merge, so the
 * merge queue takes it once its checks pass. A diff beyond the version line is
 * left for a person.
 */
async function landBump(
  gh: Github,
  deps: Deps,
  repo: string,
  pull: Pull,
  version: string,
  dryRun: boolean,
): Promise<void> {
  const say = (message: string) => {
    deps.log(message)
    deps.summary(`- ${message}`)
  }
  const sha = pull.head.sha
  if (!onlyVersionBump(await gh.changedFiles("dev", sha), version)) {
    say(
      `Not landing ${pull.html_url}: it changes more than package.json's version, so it needs a person's review.`,
    )
    return
  }
  if (dryRun) {
    say(`Would acknowledge and auto-merge ${pull.html_url}.`)
    return
  }
  const [owner = "", name = ""] = repo.split("/")
  if (!deps.actions)
    deps.log(
      `::warning::No workflow token: "${ACK_CHECK}" is written with the train's token, which dev's check doesn't count.`,
    )
  await (deps.actions ?? deps.github).rest.repos.createCommitStatus({
    owner,
    repo: name,
    sha,
    state: "success",
    context: ACK_CHECK,
    description: "Version bump only; acknowledged by the release train",
  })
  try {
    await gh.enableAutoMerge(pull.node_id)
  } catch (err) {
    // Already on, most often; either way a person can still queue it.
    say(
      `Acknowledged ${pull.html_url}, but couldn't turn on auto-merge (${(err as Error).message}). Add it to the merge queue by hand.`,
    )
    return
  }
  say(
    `Acknowledged ${pull.html_url} and turned on auto-merge; it joins the merge queue once its checks pass.`,
  )
}

function required(env: Env, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing required env var ${name}`)
  return value
}

export async function main(env: Env, deps: Deps): Promise<number> {
  try {
    const soakDays = Number(env.SOAK_DAYS?.trim() || DEFAULT_SOAK_DAYS)
    if (!Number.isFinite(soakDays) || soakDays < 0)
      throw new Error(`SOAK_DAYS must be a number of days, not "${env.SOAK_DAYS}"`)
    const step = parseStep(env.TRAIN_STEP)
    if (step === "merge") {
      // A dry run reads the PR too; it just doesn't merge.
      const gh = githubApi(deps, required(env, "GITHUB_REPOSITORY"))
      await mergeRelease(gh, deps, env.DRY_RUN === "true")
      return 0
    }

    const mainVersion = (
      JSON.parse(deps.git(["show", "origin/main:package.json"])) as {
        version: string
      }
    ).version
    const commits = parseLog(
      deps.git(["log", "--first-parent", "--format=%H%x1f%cI%x1f%s", "origin/dev", "^origin/main"]),
    )
    // A trial merge in memory: merge-tree exits 1 when the merge conflicts.
    const mergesCleanly = (sha: string) => {
      try {
        deps.git(["merge-tree", "--write-tree", "origin/main", sha])
        return true
      } catch (err) {
        if ((err as { status?: number }).status === 1) return false
        throw err
      }
    }
    const planStep: PlanStep = step === "land" ? "cut" : step
    const plan = forStep(
      planTrain({ mainVersion, commits, now: deps.now(), soakDays, mergesCleanly }),
      planStep,
    )
    const description = describePlan(plan, mainVersion, planStep)
    deps.log(description)
    deps.summary(description)
    const dryRun = env.DRY_RUN === "true"
    if (dryRun && step !== "land") {
      deps.log("Dry run: nothing written.")
      return 0
    }

    const repo = required(env, "GITHUB_REPOSITORY")
    const gh = githubApi(deps, repo)
    if (dryRun) {
      // The bump PR as it stands: a dry run doesn't refresh it.
      const { cut } = plan
      const open =
        cut && (await gh.openPulls("dev")).find((p) => p.head.ref === bumpBranch(cut.version))
      if (cut && open) await landBump(gh, deps, repo, open, cut.version, true)
      deps.log("Dry run: nothing written.")
      return 0
    }

    const { promote, stale, cut } = plan
    if (stale && !promote) {
      for (const pull of await gh.openPulls("main")) {
        if (pull.head.ref !== releaseBranch(stale.version)) continue
        await gh.closePull(
          pull.number,
          `Closed: a hotfix reached main after v${stale.version} was cut, so this conflicts. Back-merge the hotfix into dev; the next run cuts a fresh candidate.`,
        )
        await gh.deleteBranch(pull.head.ref)
        deps.log(`Closed #${pull.number}: v${stale.version} conflicts with main.`)
      }
    }
    if (promote) {
      await syncPull(
        gh,
        deps,
        {
          base: "main",
          prefix: RELEASE_PREFIX,
          branch: releaseBranch(promote.version),
          title: `Release ${promote.version}`,
          body: releaseBody(promote),
        },
        async () => {
          await gh.setBranch(releaseBranch(promote.version), promote.commit.sha)
        },
      )
    }

    if (cut) {
      const devSha = deps.git(["rev-parse", "origin/dev"]).trim()
      const branch = bumpBranch(cut.version)
      let bumpSha: string | undefined
      const bump = await syncPull(
        gh,
        deps,
        {
          base: "dev",
          prefix: BUMP_PREFIX,
          branch,
          title: bumpMessage(cut.version),
          body: bumpBody(cut, soakDays),
        },
        async (current) => {
          // Already a bump on dev's tip: leave it, so its CI and approval stand.
          if (current && (await gh.commit(current.head.sha)).parents[0]?.sha === devSha) return
          const pkg = await gh.file("package.json", devSha)
          const made = await gh.commitFile(
            devSha,
            "package.json",
            withVersion(pkg, cut.version),
            bumpMessage(cut.version),
          )
          await gh.setBranch(branch, made.sha)
          bumpSha = made.sha
        },
      )
      if (step === "land" && bump) {
        await landBump(
          gh,
          deps,
          repo,
          { ...bump, head: { ...bump.head, sha: bumpSha ?? bump.head.sha } },
          cut.version,
          false,
        )
      }
    }
    return 0
  } catch (err) {
    deps.log(`::error::${(err as Error).message}`)
    return 1
  }
}

/** The github-script entry point; returns the exit code. */
export const run = ({
  github,
  getOctokit,
}: {
  github: Octokit
  getOctokit?: (token: string) => Octokit
}): Promise<number> =>
  main(process.env, {
    github,
    ...(getOctokit &&
      process.env.ACTIONS_TOKEN && { actions: getOctokit(process.env.ACTIONS_TOKEN) }),
    git: (args) => execFileSync("git", args, { encoding: "utf8" }),
    now: () => Date.now(),
    log: (message) => process.stdout.write(`${message}\n`),
    summary: (markdown) => {
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`)
    },
  })

if (isMain(import.meta.url)) {
  const { Octokit } = await import("@octokit/rest")
  process.exitCode = await run({ github: new Octokit({ auth: process.env.GITHUB_TOKEN }) })
}
