// CI's PR analytics share one comment on a PR. Each report registers a section in
// PR_REPORT_SECTIONS below and posts it with postPrReportSection(); the comment shows
// the sections in the order they're registered. A job replaces only its own section,
// between `<!-- section:<name> -->` markers, so a push edits the comment rather than
// adding another, and a job that didn't run leaves its last section in place. A
// section that's no longer registered is dropped the next time any job writes.
//
// The jobs finish independently, in two workflows, and GitHub has no conditional
// write for comments: two jobs that read the comment at the same moment would each
// write it back without the other's section. So after writing, a job waits, reads the
// comment again and, if its section isn't there as written, writes it again. Two jobs
// that each create the comment at once keep the older one: the other job moves its
// section there and deletes the copy it made.
//
// The comment is linked as "Coverage" on the links line at the top of the PR's
// description (setPrLink in scripts/preview-deployment.ts).

import type { Octokit } from "@octokit/rest"

import { commentLink, setPrLink } from "./pr-description.ts"

/**
 * Every report in the PR analytics comment, top to bottom. `replaces` lists the
 * markers of comments the report deletes when it posts.
 */
export const PR_REPORT_SECTIONS = {
  /** scripts/coverage-report.ts */
  coverage: { replaces: ["<!-- vitest-coverage-report-marker-root -->"] },
  /** scripts/bundle-size.ts */
  "bundle-size": { replaces: ["<!-- bundle-size -->"] },
  /** scripts/lighthouse.ts */
  lighthouse: { replaces: ["<!-- lighthouse -->"] },
} satisfies Record<string, { replaces: string[] }>

export type PrReportSection = keyof typeof PR_REPORT_SECTIONS

export interface PrCommentTarget {
  github: Octokit
  repo: string
  prNumber: number
}

/** The marker that finds the shared comment. It was the coverage comment's alone. */
export const REPORT_MARKER = "<!-- coverage-report -->"
const SECTION_ORDER = Object.keys(PR_REPORT_SECTIONS) as PrReportSection[]
const ATTEMPTS = 4

interface Comment {
  id: number
  body?: string
  user?: { type?: string } | null
}

/**
 * Whether CI wrote this comment, opening with `marker`. Only those are ours to edit or
 * delete: a person quoting a marker in a comment (a review, say) must keep their comment.
 */
const postedByCI = (comment: Comment, marker: string) =>
  comment.user?.type === "Bot" && (comment.body ?? "").trimStart().startsWith(marker)

/**
 * The PR a GitHub Actions run belongs to, or null outside a pull_request run. Loads Octokit
 * only here, so a job that installs nothing can import this file and bring its own.
 */
export async function prCommentTarget(
  env: NodeJS.ProcessEnv = process.env,
): Promise<PrCommentTarget | null> {
  const repo = env.GITHUB_REPOSITORY
  const token = env.GITHUB_TOKEN
  const prNumber = Number(env.PR_NUMBER)
  if (!repo || !token || !Number.isInteger(prNumber) || prNumber <= 0) return null
  const { Octokit } = await import("@octokit/rest")
  return { github: new Octokit({ auth: token }), repo, prNumber }
}

/**
 * A report as a dropdown: `summary` (plain text: GitHub doesn't render Markdown in a
 * `<summary>`) is the line that shows while it's closed. A report with a warning
 * starts open.
 */
export function collapsible({
  title,
  summary,
  body,
  open,
}: {
  title: string
  summary: string
  body: string
  open: boolean
}): string {
  return [
    `<details${open ? " open" : ""}><summary><strong>${title}</strong>: ${summary}</summary>`,
    "",
    body,
    "",
    "</details>",
  ].join("\n")
}

const sectionPattern = (name?: string) =>
  new RegExp(`<!-- section:(${name ?? "[\\w-]+"}) -->\\n([\\s\\S]*?)\\n<!-- /section:\\1 -->`, "g")

function normalize(text: string): string {
  return text.replace(/\r\n/g, "\n").trim()
}

const isSection = (name: string): name is PrReportSection => name in PR_REPORT_SECTIONS

/**
 * Every registered section in a comment body, by name. Text outside the markers, and
 * sections no longer registered, are dropped.
 */
export function readSections(body: string | undefined): Map<PrReportSection, string> {
  const sections = new Map<PrReportSection, string>()
  for (const [, name, content] of normalize(body ?? "").matchAll(sectionPattern())) {
    if (isSection(name!)) sections.set(name, content!)
  }
  return sections
}

/** `body` with section `name` set to `content`, every section in registered order. */
export function withSection(
  body: string | undefined,
  name: PrReportSection,
  content: string,
): string {
  const sections = readSections(body)
  sections.set(name, normalize(content))
  return [
    REPORT_MARKER,
    ...SECTION_ORDER.filter((section) => sections.has(section)).map(
      (section) =>
        `<!-- section:${section} -->\n${sections.get(section)}\n<!-- /section:${section} -->`,
    ),
  ].join("\n\n")
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Sets a report's section of the PR analytics comment, creating the comment if the PR
 * has none.
 */
export async function postPrReportSection(
  { github, repo, prNumber }: PrCommentTarget,
  name: PrReportSection,
  content: string,
  { sleep = defaultSleep }: { sleep?: (ms: number) => Promise<void> } = {},
): Promise<void> {
  const staleMarkers: readonly string[] = PR_REPORT_SECTIONS[name].replaces
  const [owner = "", repoName = ""] = repo.split("/")
  const at = { owner, repo: repoName }
  const listComments = (): Promise<Comment[]> =>
    github.paginate(github.rest.issues.listComments, {
      ...at,
      issue_number: prNumber,
      per_page: 100,
    })
  const remove = (id: number) => github.rest.issues.deleteComment({ ...at, comment_id: id })
  /** The oldest comment carrying the marker: the one every job writes to. */
  const canonical = (comments: Comment[]) =>
    comments.filter((comment) => postedByCI(comment, REPORT_MARKER)).sort((a, z) => a.id - z.id)[0]

  let comments = await listComments()
  for (const comment of comments) {
    if (!staleMarkers.some((marker) => postedByCI(comment, marker))) continue
    try {
      await remove(comment.id)
    } catch (err) {
      console.warn(`Could not delete the old comment ${comment.id}: ${(err as Error).message}`)
    }
  }

  const wanted = normalize(content)
  let created: number | undefined
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const existing = canonical(comments)
    if (existing) {
      await github.rest.issues.updateComment({
        ...at,
        comment_id: existing.id,
        body: withSection(existing.body, name, wanted),
      })
      if (created !== undefined && created !== existing.id) {
        await remove(created)
        created = undefined
      }
    } else {
      const { data } = await github.rest.issues.createComment({
        ...at,
        issue_number: prNumber,
        body: withSection(undefined, name, wanted),
      })
      created = data.id
    }

    // Long enough for another job's read-then-write to land, staggered so two jobs
    // that collided don't collide again.
    await sleep(3000 + Math.random() * 4000)
    comments = await listComments()
    const current = canonical(comments)
    if (readSections(current?.body).get(name) === wanted) {
      const link = commentLink("Coverage", repo, prNumber, current!.id)
      await setPrLink({ github, repo, prNumber }, "Coverage", link, {
        log: (message) => console.warn(message),
        sleep,
      })
      return
    }
  }
  throw new Error(`another job kept overwriting the ${name} section`)
}
