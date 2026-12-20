/**
 * Gathers what review caught on the last merged pull requests into dev, for the monthly
 * sweep that looks for the same problem coming up twice (.claude/skills/repeat-bugs).
 *
 *   node scripts/review-sweep.ts [limit] > sweep.md
 *
 * For each pull request it prints the review notes people with write access and Claude left (inline comments,
 * review summaries, other comments), the commits pushed after the first of them (the
 * fix-ups), and which pull request it reverts, if any. It reads through `gh api` (REST only,
 * which is what a cloud session's GitHub access allows) and changes nothing. Pull requests
 * with nothing to show are left out.
 */
import { execFile } from "node:child_process"
import { promisify } from "node:util"

import { isMain } from "./is-main.ts"

export const DEFAULT_LIMIT = 50
/** Long enough for a finding and its evidence; a whole review summary is cut. */
export const MAX_NOTE = 1200

export interface Note {
  author: string
  at: string
  /** The file an inline comment is on. */
  path?: string
  body: string
}

export interface Entry {
  number: number
  title: string
  author: string
  mergedAt: string
  /** The pull request this one reverts. */
  reverts?: number
  notes: Note[]
  /** Subjects of the commits pushed after the first note. */
  fixups: string[]
}

/** Who the project lets write to it. Anyone can comment on a public repository, and the
 * digest is read by a Claude session, so an outsider's text stays out of it. */
const TRUSTED = new Set(["OWNER", "MEMBER", "COLLABORATOR"])
/** The bots that review; the rest post reports. */
const REVIEW_BOTS = new Set(["claude[bot]", "github-advanced-security[bot]"])
/** The reply that acknowledges a review: it says nothing about the code. */
const ACKNOWLEDGEMENT = /^\s*(\/reviewed|lgtm)\b/i

export function isReviewNote(author: string, body: string, association?: string): boolean {
  const trusted = REVIEW_BOTS.has(author) || TRUSTED.has(association ?? "")
  return trusted && body.trim() !== "" && !ACKNOWLEDGEMENT.test(body)
}

/** The pull request a revert names: GitHub's Revert button writes "Reverts owner/repo#123". */
export function revertedPr(title: string, body: string | null): number | undefined {
  if (!/^Revert "/.test(title)) return undefined
  const match = /\bReverts (?:[\w.-]+\/[\w.-]+)?#(\d+)/.exec(body ?? "")
  return match ? Number(match[1]) : undefined
}

export function clip(body: string, max = MAX_NOTE): string {
  // Until none is left: removing one comment can join the halves of another.
  let text = body
  let before: string
  do {
    before = text
    text = text.replace(/<!--[\s\S]*?-->/g, "")
  } while (text !== before)
  text = text.replaceAll("<!--", "").trim()
  return text.length > max ? `${text.slice(0, max)} […]` : text
}

/** Answers one page of a REST list: `path` is under the repository, query string included. */
export type GetPage = (path: string) => Promise<unknown[]>

const PER_PAGE = 100

/** Every item of a REST list, a page at a time: gh's own --paginate can stop early. */
export async function* pagesOf<T>(get: GetPage, path: string): AsyncGenerator<T[]> {
  const join = path.includes("?") ? "&" : "?"
  for (let page = 1; ; page++) {
    const items = (await get(`${path}${join}per_page=${PER_PAGE}&page=${page}`)) as T[]
    yield items
    if (items.length < PER_PAGE) return
  }
}

async function all<T>(get: GetPage, path: string): Promise<T[]> {
  const items: T[] = []
  for await (const page of pagesOf<T>(get, path)) items.push(...page)
  return items
}

interface User {
  user: { login: string } | null
  author_association?: string
}
interface Comment extends User {
  created_at: string
  body: string | null
  path?: string
}
interface Review extends User {
  submitted_at: string | null
  body: string | null
}
interface Commit {
  commit: { message: string; committer: { date?: string } | null }
  parents?: unknown[]
}
interface Pull extends User {
  number: number
  title: string
  body: string | null
  merged_at: string | null
  updated_at: string
}
type Merged = Pull & { merged_at: string }

async function entryFor(get: GetPage, pull: Merged): Promise<Entry> {
  const [inline, reviews, comments, commits] = await Promise.all([
    all<Comment>(get, `pulls/${pull.number}/comments`),
    all<Review>(get, `pulls/${pull.number}/reviews`),
    all<Comment>(get, `issues/${pull.number}/comments`),
    all<Commit>(get, `pulls/${pull.number}/commits`),
  ])
  const notes: Note[] = [
    ...inline.map((c) => ({ from: c, at: c.created_at, path: c.path, body: c.body })),
    ...reviews.map((r) => ({ from: r, at: r.submitted_at, body: r.body })),
    ...comments.map((c) => ({ from: c, at: c.created_at, body: c.body })),
  ]
    .map(({ from, at, body, ...rest }) => ({
      ...rest,
      author: from.user?.login ?? "ghost",
      association: from.author_association,
      at: at ?? "",
      body: body ?? "",
    }))
    .filter((note) => isReviewNote(note.author, note.body, note.association))
    .map(({ association: _, ...note }) => ({ ...note, body: clip(note.body) }))
    .sort((a, b) => a.at.localeCompare(b.at))

  const first = notes.find((note) => note.at !== "")?.at
  const fixups = first
    ? commits
        // A merge of the base only updates the branch.
        .filter((commit) => (commit.parents?.length ?? 1) < 2)
        .filter((commit) => (commit.commit.committer?.date ?? "") > first)
        .map((commit) => commit.commit.message.split("\n")[0]!)
    : []
  return {
    number: pull.number,
    title: pull.title,
    author: pull.user?.login ?? "ghost",
    mergedAt: pull.merged_at,
    reverts: revertedPr(pull.title, pull.body),
    notes,
    fixups,
  }
}

/** The last `limit` pull requests merged into `base`, newest first, with their review notes. */
export async function collect(
  get: GetPage,
  { limit = DEFAULT_LIMIT, base = "dev" }: { limit?: number; base?: string } = {},
): Promise<Entry[]> {
  const merged: Merged[] = []
  const list = `pulls?base=${base}&state=closed&sort=updated&direction=desc`
  const newestFirst = (a: Merged, b: Merged) => b.merged_at.localeCompare(a.merged_at)
  // Sorted by last update, not by merge, so an old pull request someone touched today comes
  // first. Nothing further down merged after the last one read was updated: stop once the
  // `limit` newest merges held are all at least that new.
  for await (const page of pagesOf<Pull>(get, list)) {
    merged.push(...page.filter((pull): pull is Merged => pull.merged_at !== null))
    const oldestKept = merged.sort(newestFirst)[limit - 1]
    const last = page.at(-1)
    if (oldestKept && last && oldestKept.merged_at >= last.updated_at) break
  }
  const entries: Entry[] = []
  for (const pull of merged.slice(0, limit)) entries.push(await entryFor(get, pull))
  return entries
}

/** Whether a pull request has anything for the sweep to read. */
export const hasSignal = (entry: Entry): boolean =>
  entry.notes.length > 0 || entry.fixups.length > 0 || entry.reverts !== undefined

export function render(entries: Entry[]): string {
  const shown = entries.filter(hasSignal)
  const lines = [
    `# Review sweep: ${entries.length} merged pull requests, ${shown.length} with review notes, fix-ups or reverts`,
  ]
  for (const entry of shown) {
    lines.push("", `## #${entry.number} ${entry.title}`)
    lines.push(`By ${entry.author}, merged ${entry.mergedAt.slice(0, 10)}.`)
    if (entry.reverts !== undefined) lines.push(`Reverts #${entry.reverts}.`)
    if (entry.fixups.length > 0) {
      lines.push("", "Commits after the first review note:")
      lines.push(...entry.fixups.map((subject) => `- ${subject}`))
    }
    for (const note of entry.notes) {
      lines.push("", `**${note.author}**${note.path ? ` on \`${note.path}\`` : ""}:`, "", note.body)
    }
  }
  return `${lines.join("\n")}\n`
}

/* v8 ignore start -- the command line, exercised by running it */
if (isMain(import.meta.url)) {
  const repository = process.env.GITHUB_REPOSITORY ?? "digitalgroundgame/pragmatic-papers"
  const limit = Number(process.argv[2] ?? DEFAULT_LIMIT)
  if (!Number.isInteger(limit) || limit < 1) {
    console.error("Usage: node scripts/review-sweep.ts [limit]")
    process.exit(2)
  }
  const gh = promisify(execFile)
  const get: GetPage = async (path) => {
    const { stdout } = await gh("gh", ["api", `repos/${repository}/${path}`], {
      maxBuffer: 64 << 20,
    })
    return JSON.parse(stdout) as unknown[]
  }
  process.stdout.write(render(await collect(get, { limit })))
}
/* v8 ignore stop */
