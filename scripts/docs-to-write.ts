/**
 * Keeps a "Docs to write" issue: the features merged into dev that readers or staff will
 * notice, each with a research brief Claude writes for whoever writes the help doc. Run
 * under plain Node 24 (no install needed) by .github/workflows/docs-to-write.yml:
 *
 *   node scripts/docs-to-write.ts plan      # before Claude
 *   node scripts/docs-to-write.ts publish   # after Claude
 *
 * - **plan** finds the PRs a push to dev merged (the merge queue can push several at once),
 *   or the PR given by hand. Each `feat` PR without the `no docs` label gets a brief: plan
 *   writes what Claude reads (the PR, its files and diff) to PR_DIR/<pr>.md. A release
 *   candidate's bump commit instead retitles the lists it closes to "Docs to write for
 *   vX.Y.Z", which the release PR links to.
 * - **publish** posts Claude's brief as a comment on the list and adds the PR to the
 *   list's checklist, with a link to the brief. Run again for the same PR, it edits both
 *   in place and keeps the box as a person left it.
 *
 * A list holds the features merged after one candidate (the version in package.json at
 * their merge commit), so it's found by that version, `after=X.Y.Z` in its body, whatever
 * its title says by then: a feature merged just before the bump lands in the right list
 * even when its brief is published after the bump retitled it.
 *
 * The brief is notes for a person, never text to paste: AI does the research and people
 * write the docs. Briefs stay in GitHub and never reach the admin.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import {
  afterMarker,
  afterVersion,
  DOCS_TO_WRITE_LABELS as LABELS,
  isReleaseTitle,
  itemPattern,
  ITEMS_END,
  ITEMS_START,
  listTitle,
  releaseTitle,
} from "../src/plugins/docs/docsToWriteList.ts"

export { afterMarker, LABELS, listTitle, releaseTitle }

const TYPE_RE = /^(\w+)(?:\([^)]*\))?!?:/
const BUMP_RE = /^Bump package\.json to v(\d+\.\d+\.\d+)\b/
/** Per-file and whole-diff limits on what Claude is handed; it can read the files themselves. */
const PATCH_MAX = 6_000
const DIFF_MAX = 120_000
const FILE_PAGES = 30
const ISSUE_PAGES = 5

// --- Pure helpers ---------------------------------------------------------------------

export interface Pull {
  number: number
  title: string
  body?: string | null
  html_url: string
  merged_at?: string | null
  base: { ref: string }
  labels: { name: string }[]
  user?: { login: string } | null
}

export interface PullFile {
  filename: string
  status: string
  additions: number
  deletions: number
  patch?: string
}

export interface Issue {
  number: number
  title: string
  body?: string | null
  html_url: string
  state: string
  pull_request?: unknown
}

export interface Brief {
  doc: "new" | "update" | "none"
  where: string
  brief: string
}

/** Why a merged PR gets no brief, or null when it gets one. */
export function skipReason(pull: Pull): string | null {
  if (TYPE_RE.exec(pull.title)?.[1] !== "feat") return "it isn't a feat PR"
  if (pull.labels.some((label) => label.name === LABELS.skip))
    return `it has the \`${LABELS.skip}\` label`
  return null
}

/** The version a release candidate's bump commit cuts, from its subject. */
export function bumpedVersion(subject: string): string | null {
  return BUMP_RE.exec(subject)?.[1] ?? null
}

const briefMarker = (pr: number): string => `<!-- docs-to-write:pr=${pr} -->`

export function listBody(after: string): string {
  return [
    `Features merged into dev since the v${after} release candidate that readers or staff will notice. Each has a research brief in the comments below: what changed, who it affects, where to find it, how to try it, and which help doc it belongs in.`,
    "",
    "Write or update the doc in the admin (**Help → Docs**), then tick it off here. A brief is notes for you, not text to paste: AI does the research, people write the docs.",
    "",
    `Add the \`${LABELS.skip}\` label to a feat PR before it merges to keep it off this list.`,
    "",
    ITEMS_START,
    ITEMS_END,
    "",
    afterMarker(after),
  ].join("\n")
}

const DOC_NOTE: Record<Brief["doc"], string> = {
  new: "new doc",
  update: "update a doc",
  none: "probably no doc needed",
}

/** One line of the checklist. */
export function itemLine(pull: Pull, brief: Brief | null, briefUrl: string | null): string {
  const title = pull.title.replace(/\s*\(#\d+\)$/, "")
  const parts = [`#${pull.number} ${title}`]
  if (brief && briefUrl) parts.push(`[brief](${briefUrl}) (${DOC_NOTE[brief.doc]})`)
  else if (briefUrl) parts.push(`no brief: [Claude's run failed](${briefUrl})`)
  return parts.join(" · ")
}

/**
 * The list's body with `line` as PR `pr`'s item: replaced in place, keeping its box as a
 * person left it, or added at the end of the items.
 */
export function withItem(body: string, pr: number, line: string): string {
  let start = body.indexOf(ITEMS_START)
  let end = body.indexOf(ITEMS_END)
  if (start < 0 || end < start) {
    body = `${body.trimEnd()}\n\n${ITEMS_START}\n${ITEMS_END}\n`
    start = body.indexOf(ITEMS_START)
    end = body.indexOf(ITEMS_END)
  }
  const items = body
    .slice(start + ITEMS_START.length, end)
    .split("\n")
    .filter((item) => item.trim() !== "")
  const at = items.findIndex((item) => itemPattern(pr).test(item))
  const box = at >= 0 ? items[at]!.slice(0, 5) : "- [ ]"
  const item = `${box} ${line}`
  if (at >= 0) items[at] = item
  else items.push(item)
  return `${body.slice(0, start)}${ITEMS_START}\n${items.join("\n")}\n${body.slice(end)}`
}

export function briefComment(pull: Pull, brief: Brief): string {
  return [
    `### Brief: [#${pull.number}](${pull.html_url}) ${pull.title.replace(/\s*\(#\d+\)$/, "")}`,
    "",
    `**Doc:** ${DOC_NOTE[brief.doc]}${brief.where ? `: ${brief.where}` : ""}`,
    "",
    brief.brief.trim(),
    "",
    "---",
    "_Research notes Claude drafted from the PR, for the person writing the doc. Check them against the site before relying on them, and write the doc in your own words._",
    "",
    briefMarker(pull.number),
  ].join("\n")
}

/** Claude's structured output, or null when the run left none or it doesn't parse. */
export function parseBrief(text: string): Brief | null {
  if (!text.trim()) return null
  try {
    const value = JSON.parse(text) as Partial<Brief>
    if (!["new", "update", "none"].includes(value.doc as string)) return null
    if (typeof value.brief !== "string" || !value.brief.trim()) return null
    return { doc: value.doc as Brief["doc"], where: String(value.where ?? ""), brief: value.brief }
  } catch {
    return null
  }
}

export function fence(text: string, info = ""): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([run]) => run.length))
  const ticks = "`".repeat(longest + 1)
  return `${ticks}${info}\n${text}\n${ticks}`
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n… (cut)`
}

/** What Claude reads: the PR, its labels, files and diff, every value from the PR fenced. */
export function prFile(pull: Pull, files: PullFile[]): string {
  const lines = [
    `# #${pull.number}: ${pull.title}`,
    "",
    `Labels: ${pull.labels.map((label) => label.name).join(", ") || "none"}`,
    `Merged: ${pull.merged_at ?? "not merged"}`,
    "",
    "## Description",
    "",
    fence(pull.body ?? ""),
    "",
    `## Files (${files.length})`,
    "",
    ...files.map(
      (file) => `- ${file.status} ${file.filename} (+${file.additions} -${file.deletions})`,
    ),
    "",
    "## Diff",
    "",
  ]
  let used = 0
  for (const file of files) {
    if (!file.patch) continue
    if (used > DIFF_MAX) {
      lines.push("(The rest of the diff is left out: read the files in the checkout.)")
      break
    }
    const patch = clip(file.patch, PATCH_MAX)
    used += patch.length
    lines.push(`### ${file.filename}`, "", fence(patch, "diff"), "")
  }
  return lines.join("\n")
}

// --- GitHub ---------------------------------------------------------------------------

export interface Deps {
  env: Record<string, string | undefined>
  fetch: typeof fetch
  output: (name: string, value: string) => void
  log: (message: string) => void
  readFile: (path: string) => string
  writeFile: (path: string, text: string) => void
}

function github(deps: Deps) {
  const repo = deps.env.GITHUB_REPOSITORY!
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const url = `https://api.github.com${path.replace("{repo}", repo)}`
    const response = await deps.fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${deps.env.GH_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) {
      const text = await response.text().catch(() => "")
      throw new Error(`${method} ${url.split("?")[0]} → ${response.status} ${text.slice(0, 300)}`)
    }
    return (response.status === 204 ? null : await response.json()) as T
  }
  return { repo, call }
}

type GitHub = ReturnType<typeof github>

async function versionAt(gh: GitHub, ref: string): Promise<string> {
  const file = await gh.call<{ content: string }>(
    "GET",
    `/repos/{repo}/contents/package.json?ref=${ref}`,
  )
  return (JSON.parse(Buffer.from(file.content, "base64").toString("utf8")) as { version: string })
    .version
}

/** The list for features merged after `after`, open or closed, or null. */
async function findList(gh: GitHub, after: string): Promise<Issue | null> {
  const label = encodeURIComponent(LABELS.list)
  for (let page = 1; page <= ISSUE_PAGES; page++) {
    const batch = await gh.call<Issue[]>(
      "GET",
      `/repos/{repo}/issues?labels=${label}&state=all&per_page=100&page=${page}`,
    )
    const found = batch.find(
      (issue) => !issue.pull_request && (issue.body ?? "").includes(afterMarker(after)),
    )
    if (found) return found
    if (batch.length < 100) break
  }
  return null
}

async function pullFiles(gh: GitHub, pr: number): Promise<PullFile[]> {
  const files: PullFile[] = []
  for (let page = 1; page <= FILE_PAGES; page++) {
    const batch = await gh.call<PullFile[]>(
      "GET",
      `/repos/{repo}/pulls/${pr}/files?per_page=100&page=${page}`,
    )
    files.push(...batch)
    if (batch.length < 100) break
  }
  return files
}

// --- Commands -------------------------------------------------------------------------

/** -1, 0 or 1 as version `a` comes before, is, or comes after `b`. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number))
  for (let i = 0; i < 3; i++) if (x![i] !== y![i]) return Math.sign(x![i]! - y![i]!)
  return 0
}

/**
 * A candidate's bump merged: every list of features since an earlier version is its list now.
 * That's usually one, but a hotfix back-merged into dev moves dev's version partway through
 * a cycle, which leaves the features merged before it on a list of their own.
 */
async function closeLists(gh: GitHub, deps: Deps, version: string): Promise<void> {
  const label = encodeURIComponent(LABELS.list)
  let closed = 0
  for (let page = 1; page <= ISSUE_PAGES; page++) {
    const batch = await gh.call<Issue[]>(
      "GET",
      `/repos/{repo}/issues?labels=${label}&state=all&per_page=100&page=${page}`,
    )
    for (const issue of batch) {
      const after = afterVersion(issue.body ?? "")
      if (issue.pull_request || !after || isReleaseTitle(issue.title)) continue
      if (compareVersions(after, version) >= 0) continue
      await gh.call("PATCH", `/repos/{repo}/issues/${issue.number}`, {
        title: releaseTitle(version),
      })
      deps.log(
        `#${issue.number} (features after v${after}) is now the docs to write for v${version}.`,
      )
      closed++
    }
    if (batch.length < 100) break
  }
  if (closed === 0) deps.log(`v${version} is cut, and no features since the last one needed docs.`)
}

/** A PR to brief: its number, its merge commit, and the candidate it came after. */
export interface Planned {
  pr: number
  sha: string
  after: string
}

export interface Commit {
  sha: string
  commit: { message: string }
  parents: { sha: string }[]
}

/**
 * The commits on dev's own line from `head` back to `before`, oldest first: each one's first
 * parent, so a back-merge counts as one commit and main's own commits (a hotfix's bump among
 * them) stay out.
 */
export function firstParentLine(commits: Commit[], head: string, before: string): Commit[] {
  const bySha = new Map(commits.map((commit) => [commit.sha, commit]))
  const line: Commit[] = []
  for (
    let at = bySha.get(head);
    at && at.sha !== before;
    at = bySha.get(at.parents[0]?.sha ?? "")
  ) {
    line.unshift(at)
  }
  return line
}

/** The commits a push to dev brought, oldest first (a merge queue push can carry several). */
async function pushedCommits(gh: GitHub, env: Deps["env"]): Promise<Commit[]> {
  const before = env.BEFORE ?? ""
  if (before && !/^0+$/.test(before)) {
    const compare = await gh.call<{ commits: Commit[] }>(
      "GET",
      `/repos/{repo}/compare/${before}...${env.SHA}`,
    )
    return firstParentLine(compare.commits, env.SHA!, before)
  }
  return [await gh.call<Commit>("GET", `/repos/{repo}/commits/${env.SHA}`)]
}

/** Writes `pull` down for Claude when it gets a brief. */
async function planPull(gh: GitHub, deps: Deps, pull: Pull, sha: string): Promise<Planned | null> {
  const skip = skipReason(pull)
  if (skip) {
    deps.log(`#${pull.number} gets no brief: ${skip}.`)
    return null
  }
  const after = await versionAt(gh, sha)
  deps.writeFile(
    `${deps.env.PR_DIR}/${pull.number}.md`,
    prFile(pull, await pullFiles(gh, pull.number)),
  )
  deps.log(`#${pull.number} gets a brief, on the list of features after v${after}.`)
  return { pr: pull.number, sha, after }
}

/**
 * Decides which PRs the push (BEFORE..SHA) or the hand run (PR) brief, and writes what
 * Claude reads for each to PR_DIR/<pr>.md. A bump among the push's commits retitles the
 * lists it closes. Outputs `brief=true|false` and `prs`, a JSON list of `Planned`.
 */
async function plan(deps: Deps): Promise<number> {
  const gh = github(deps)
  const { env } = deps
  const planned: Planned[] = []
  if (env.PR) {
    const pull = await gh.call<Pull & { merge_commit_sha?: string | null }>(
      "GET",
      `/repos/{repo}/pulls/${env.PR}`,
    )
    const sha = pull.merge_commit_sha ?? ""
    if (!pull.merged_at || !sha) {
      deps.log(`#${pull.number} hasn't merged, so there's nothing to write a doc for yet.`)
    } else {
      const one = await planPull(gh, deps, pull, sha)
      if (one) planned.push(one)
    }
  } else {
    for (const commit of await pushedCommits(gh, env)) {
      const bumped = bumpedVersion(commit.commit.message)
      if (bumped) {
        await closeLists(gh, deps, bumped)
        continue
      }
      const pulls = await gh.call<Pull[]>("GET", `/repos/{repo}/commits/${commit.sha}/pulls`)
      const merged = pulls.find((candidate) => candidate.merged_at && candidate.base.ref === "dev")
      if (!merged) {
        deps.log(`No merged PR into dev for ${commit.sha.slice(0, 7)}.`)
        continue
      }
      const one = await planPull(gh, deps, merged, commit.sha)
      if (one) planned.push(one)
    }
  }
  deps.output("brief", String(planned.length > 0))
  deps.output("prs", JSON.stringify(planned))
  return 0
}

/** Posts the brief on the list for AFTER and adds PR to its checklist. */
async function publish(deps: Deps): Promise<number> {
  const gh = github(deps)
  const { env } = deps
  const after = env.AFTER!
  const pull = await gh.call<Pull>("GET", `/repos/{repo}/pulls/${env.PR}`)
  const brief = parseBrief(env.BRIEF_FILE ? deps.readFile(env.BRIEF_FILE) : "")

  let list = await findList(gh, after)
  if (!list) {
    list = await gh.call<Issue>("POST", "/repos/{repo}/issues", {
      title: listTitle(after),
      body: listBody(after),
      labels: [LABELS.list, "documentation"],
    })
    deps.log(`Started #${list.number}, the docs to write after v${after}.`)
  }

  let briefUrl: string | null = env.RUN_URL ?? null
  if (brief) {
    const marker = briefMarker(pull.number)
    const body = briefComment(pull, brief)
    let existing: { id: number; html_url: string } | undefined
    for (let page = 1; page <= ISSUE_PAGES && !existing; page++) {
      const batch = await gh.call<{ id: number; body?: string; html_url: string }[]>(
        "GET",
        `/repos/{repo}/issues/${list.number}/comments?per_page=100&page=${page}`,
      )
      existing = batch.find((comment) => (comment.body ?? "").includes(marker))
      if (batch.length < 100) break
    }
    const comment = existing
      ? await gh.call<{ html_url: string }>(
          "PATCH",
          `/repos/{repo}/issues/comments/${existing.id}`,
          { body },
        )
      : await gh.call<{ html_url: string }>(
          "POST",
          `/repos/{repo}/issues/${list.number}/comments`,
          { body },
        )
    briefUrl = comment.html_url
  } else {
    deps.log(`Claude left no brief for #${pull.number}; listing it with a link to the run.`)
  }

  // Another run may edit the list at the same moment (GitHub has no conditional write),
  // so read it back and write again until the item is there.
  const line = itemLine(pull, brief, briefUrl)
  for (let attempt = 1; attempt <= 3; attempt++) {
    const current = await gh.call<Issue>("GET", `/repos/{repo}/issues/${list.number}`)
    await gh.call("PATCH", `/repos/{repo}/issues/${list.number}`, {
      body: withItem(current.body ?? "", pull.number, line),
    })
    const written = await gh.call<Issue>("GET", `/repos/{repo}/issues/${list.number}`)
    if ((written.body ?? "").includes(line)) {
      deps.log(`#${pull.number} is on ${list.html_url}.`)
      deps.output("list", list.html_url)
      return 0
    }
  }
  throw new Error(`Couldn't add #${pull.number} to #${list.number}: another run kept replacing it.`)
}

const COMMANDS = { plan, publish } as const

export async function main(args: string[], deps: Deps): Promise<number> {
  const command = COMMANDS[args[0] as keyof typeof COMMANDS]
  if (!command) {
    deps.log(`Usage: node scripts/docs-to-write.ts <${Object.keys(COMMANDS).join("|")}>`)
    return 1
  }
  return command(deps)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = (name: string, value: string) => {
    if (!process.env.GITHUB_OUTPUT) return process.stdout.write(`${name}=${value}\n`)
    const delimiter = `EOF_${Math.random().toString(36).slice(2)}`
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}<<${delimiter}\n${value}\n${delimiter}\n`)
  }
  main(process.argv.slice(2), {
    env: process.env,
    fetch,
    output,
    log: (message) => process.stdout.write(`${message}\n`),
    readFile: (path) => readFileSync(path, "utf8"),
    writeFile: (path, text) => writeFileSync(path, text),
  }).then(
    (code) => (process.exitCode = code),
    (error: Error) => {
      process.stderr.write(`${error.message}\n`)
      process.exitCode = 1
    },
  )
}
