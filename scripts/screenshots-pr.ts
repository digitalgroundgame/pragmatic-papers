/**
 * The PR side of .github/workflows/screenshots.yml and pr-events.yml, run through
 * actions/github-script, which hands it an authenticated Octokit (no install needed):
 *
 *   run({ github, args: ["changed"] })   # description edited: did the Screenshots line change?
 *   run({ github, args: ["resolve"] })   # before the screenshots: which pages, and is the preview up?
 *   run({ github, args: ["post"] })      # after: upload the images and post them in a comment
 *
 * `node scripts/screenshots-pr.ts <command>` runs it locally, with GITHUB_TOKEN.
 *
 * A PR opts in with a line in its description naming the pages to screenshot:
 *
 *   Screenshots: / /articles/some-slug
 *
 * `resolve` reads the PR fresh, checks it's from this repository, has that line, and has
 * a live preview for its head commit (a successful Preview Deployment, as
 * scripts/preview-deployment.ts records it), and outputs the pages and the preview's URL.
 *
 * `post` uploads each image as a PR attachment, the request a browser's drag-and-drop (or
 * `gh pr comment --attach`) makes, so the images load wherever the PR does, the GitHub
 * mobile app included. GitHub's attachment upload refuses the workflow's own token and
 * GitHub App tokens, so the images go up with UPLOAD_TOKEN, a person's token; the comment
 * goes up with the Octokit github-script hands over, which the workflow signs in as the
 * deployment bot, so it doesn't carry that person's name. It replaces the comment from the
 * last run, found by MARKER, and touches no other comment.
 */
import { appendFileSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import type { Octokit } from "@octokit/rest"

export const MARKER = "<!-- screenshots -->"
export const ENVIRONMENT = "Preview"
export const UPLOAD_URL = "https://uploads.github.com/user-attachments/assets"

/** A `Screenshots:` line, bold or listed or not. */
const LINE = /^[\s>*_-]*screenshots\s*:[*_\s]*(.*)$/im

/** A page path on the preview: no host, no spaces, nothing a shell or Markdown reads. */
const PATH = /^\/[A-Za-z0-9._~/?=&%-]*$/

/** The paths a `Screenshots:` line names, or null when there's no line. */
export function screenshotsLine(body: string): string[] | null {
  const match = body.replace(/\r/g, "").match(LINE)
  if (!match) return null
  return (match[1] ?? "")
    .replace(/`/g, " ")
    .split(/[\s,]+/)
    .filter(Boolean)
}

/** The line's pages, de-duplicated; throws on anything that isn't a page path. */
export function pagePaths(body: string): string[] {
  const paths = screenshotsLine(body) ?? []
  const bad = paths.filter((path) => !PATH.test(path))
  if (bad.length) throw new Error(`Not a page path: ${bad.join(", ")}`)
  return [...new Set(paths)]
}

/**
 * Whether an edit changed what to screenshot. A title change, or an edit elsewhere in
 * the description, keeps the comment from the last run.
 */
export function lineChanged(before: string, after: string): boolean {
  const pages = (body: string) => JSON.stringify(screenshotsLine(body))
  return screenshotsLine(after) !== null && pages(before) !== pages(after)
}

/** The comment, with each `(screenshots/<file>)` swapped for its uploaded URL. */
export function commentBody(table: string, sha: string, urls: Record<string, string>): string {
  let linked = table
  for (const [file, url] of Object.entries(urls))
    linked = linked.replaceAll(`(${file})`, `(${url})`)
  return [
    MARKER,
    "## Screenshots",
    "",
    `Taken from the preview at ${sha}. Each deploy, or edit of the description's Screenshots line, replaces this comment.`,
    "",
    linked,
  ].join("\n")
}

/** The images the table links to, in order. */
export function imageFiles(table: string): string[] {
  return [...new Set([...table.matchAll(/\]\((screenshots\/[^)\s]+\.png)\)/g)].map((m) => m[1]!))]
}

/** The workflow's env; not NodeJS.ProcessEnv, which the app's typings narrow. */
export type Env = Record<string, string | undefined>

export interface Deps {
  github: Octokit
  log: (message: string) => void
  /** Sets a step output (GITHUB_OUTPUT). */
  output: (name: string, value: string) => void
  /** Adds to the job summary (GITHUB_STEP_SUMMARY). */
  summary: (markdown: string) => void
  readFile: (path: string) => Buffer
  fetch: typeof fetch
}

function required(env: Env, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing required env var ${name}`)
  return value
}

function prNumber(value: string): number {
  if (!/^\d+$/.test(value)) throw new Error(`Not a PR number: "${value}"`)
  return Number(value)
}

function repoParams(env: Env) {
  const [owner = "", repo = ""] = required(env, "GITHUB_REPOSITORY").split("/")
  return { owner, repo }
}

async function changed(env: Env, deps: Deps): Promise<void> {
  const take = lineChanged(env.OLD_BODY ?? "", env.BODY ?? "")
  if (take) deps.log("The Screenshots line changed.")
  deps.output("take", String(take))
}

/** The URL of the commit's latest Preview Deployment, when it's live. */
async function previewUrl(deps: Deps, env: Env, ref: string, sha: string) {
  const at = repoParams(env)
  const { data: deployments } = await deps.github.rest.repos.listDeployments({
    ...at,
    environment: ENVIRONMENT,
    ref,
    per_page: 100,
  })
  const latest = deployments.find((d) => d.sha === sha)
  if (!latest) return undefined
  const { data: statuses } = await deps.github.rest.repos.listDeploymentStatuses({
    ...at,
    deployment_id: latest.id,
    per_page: 1,
  })
  const status = statuses[0]
  return status?.state === "success" ? status.environment_url || undefined : undefined
}

async function resolve(env: Env, deps: Deps): Promise<void> {
  const at = repoParams(env)
  const pr = prNumber(required(env, "PR_NUMBER"))
  const { data: pull } = await deps.github.rest.pulls.get({ ...at, pull_number: pr })
  const skip = (reason: string) => {
    deps.log(reason)
    deps.output("skip", "true")
  }
  if (pull.head.repo?.full_name !== `${at.owner}/${at.repo}`)
    return skip(`PR #${pr} comes from a fork; only this repository's PRs get screenshots.`)
  const paths = pagePaths(pull.body ?? "")
  if (!paths.length) return skip(`No Screenshots line on PR #${pr}; nothing to take.`)
  const url = await previewUrl(deps, env, pull.head.ref, pull.head.sha)
  if (!url)
    return skip(`The preview for ${pull.head.sha.slice(0, 7)} isn't up; its deploy will take them.`)
  deps.output("number", String(pr))
  deps.output("sha", pull.head.sha)
  deps.output("url", url)
  deps.output("paths", paths.join(" "))
}

async function upload(env: Env, deps: Deps, file: string): Promise<string> {
  const name = file.split("/").pop()!
  const query = new URLSearchParams({
    name,
    content_type: "image/png",
    repository_id: required(env, "REPOSITORY_ID"),
  })
  let last = ""
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await deps.fetch(`${UPLOAD_URL}?${query}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${required(env, "UPLOAD_TOKEN")}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(deps.readFile(file)),
    })
    if (response.ok) {
      const { url } = (await response.json()) as { url?: string }
      if (url) return url
      last = "no url in the answer"
    } else {
      last = `${response.status} ${await response.text()}`
      // Only a server error is worth another try.
      if (response.status < 500) break
    }
  }
  throw new Error(`Uploading ${name} failed: ${last}`)
}

async function post(env: Env, deps: Deps): Promise<void> {
  if (!env.UPLOAD_TOKEN?.trim()) {
    const note =
      "SCREENSHOTS_TOKEN is not set, so nothing was posted. The screenshots are in this run's artifacts."
    deps.log(`::notice::${note}`)
    deps.summary(note)
    return
  }
  const at = repoParams(env)
  const pr = prNumber(required(env, "PR_NUMBER"))
  const dir = required(env, "SCREENSHOTS_DIR")
  const table = deps.readFile(`${dir}/comment.md`).toString("utf8")
  const urls: Record<string, string> = {}
  for (const file of imageFiles(table))
    urls[file] = await upload(env, deps, `${dir}/${file.slice("screenshots/".length)}`)

  const { data: comments } = await deps.github.rest.issues.listComments({
    ...at,
    issue_number: pr,
    per_page: 100,
  })
  const old = comments.filter((c) => c.body?.startsWith(MARKER)).map((c) => c.id)
  await deps.github.rest.issues.createComment({
    ...at,
    issue_number: pr,
    body: commentBody(table, required(env, "SHA"), urls),
  })
  for (const id of old) await deps.github.rest.issues.deleteComment({ ...at, comment_id: id })
  deps.log(`Posted ${Object.keys(urls).length} screenshot(s) on PR #${pr}.`)
}

const COMMANDS = { changed, resolve, post }

export async function main(argv: string[], env: Env, deps: Deps): Promise<number> {
  const command = COMMANDS[argv[0] as keyof typeof COMMANDS]
  if (!command) {
    deps.log("Usage: screenshots-pr.ts changed|resolve|post")
    return 2
  }
  try {
    await command(env, deps)
    return 0
  } catch (err) {
    deps.log(`::error::${(err as Error).message}`)
    return 1
  }
}

const append = (file: string | undefined, text: string) => {
  if (file) appendFileSync(file, text)
}

/** The github-script entry point; returns the exit code. */
export const run = ({ github, args }: { github: Octokit; args: string[] }): Promise<number> =>
  main(args, process.env, {
    github,
    log: (message) => process.stdout.write(`${message}\n`),
    output: (name, value) => append(process.env.GITHUB_OUTPUT, `${name}=${value}\n`),
    summary: (markdown) => append(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`),
    readFile: (path) => readFileSync(path),
    fetch: (input, init) => fetch(input, init),
  })

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { Octokit } = await import("@octokit/rest")
  const github = new Octokit({ auth: process.env.GITHUB_TOKEN })
  process.exitCode = await run({ github, args: process.argv.slice(2) })
}
