/**
 * The PR side of CI's "Deploy Storybook" job (.github/workflows/ci.yml), run through
 * actions/github-script, which hands it an authenticated Octokit (no install needed):
 *
 *   run({ github, args: ["deploy"] })   # after a preview upload: record it as a Deployment
 *   run({ github, args: ["link"] })     # then link the components it changes
 *   run({ github, args: ["close"] })    # PR closed or merged (.github/workflows/storybook-close.yml)
 *
 * `node scripts/storybook-pr.ts <command>` runs it locally, with GITHUB_TOKEN.
 *
 * `deploy` records the preview as a GitHub Deployment of the PR's branch in the
 * "Storybook" environment, so the PR's deployments list it next to the
 * site's Preview (scripts/preview-deployment.ts), and marks the PR's older ones
 * inactive. `close` marks all of them inactive, as the site's Preview does;
 * storybook-close.yml then deletes the Worker Preview itself.
 *
 * `link` rewrites the block between LINKS_START and LINKS_END in the PR's
 * description: a link to each component the PR changes in the preview. It goes
 * under the showcase links and the links line, else at the top (see
 * scripts/pr-description.ts), where reviewers see it first. A PR that changes no
 * component gets no block, and loses one it had.
 *
 * A component is matched through the build's index.json: a changed file that
 * is a story file or a story's `component`, else the stories nearest above it
 * (say `Media/CMSImage/index.tsx` under `Media/Media.stories.tsx`), as long
 * as that folder has only a few of them: a helper in `components/ui` shouldn't
 * list all 27 primitives. Under `src/app/` a folder is a route, and the routes
 * below it aren't part of its components, so there only the file's own folder
 * counts: a page under `(frontend)/articles/` isn't `(frontend)/not-found.tsx`.
 *
 * Edits made with the workflow's token start no workflow, so this can't loop.
 */
import { appendFileSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import type { Octokit } from "@octokit/rest"

import { blockEnd, blockStart, editPrBody, renderBlock, withBlock } from "./pr-description.ts"

export const LINKS_START = blockStart("storybook-links")
export const LINKS_END = blockEnd("storybook-links")
export const ENVIRONMENT = "Storybook"

/** More components than this are summarised as "and N more". */
export const MAX_COMPONENTS = 20
/** A folder with more stories than this is too broad to match a file by folder alone. */
export const MAX_STORIES_PER_FOLDER = 3

/** Route folders: their stories cover their own files, not the routes nested below. */
const ROUTES = /^src\/app\//

/** Changed files that never render a component on their own. */
const IGNORED = /(^|\/)__tests__\/|\.test\.tsx?$|^src\/migrations\/|^src\/payload-types\.ts$/

/** An entry of Storybook's index.json. */
export interface IndexEntry {
  id: string
  title: string
  type: "docs" | "story"
  importPath: string
  componentPath?: string
}

export interface Component {
  title: string
  /** The entry to link: the component's docs page, else its first story. */
  id: string
  type: "docs" | "story"
}

const repoPath = (path: string) => path.replace(/^\.\//, "")
const dirname = (path: string) => path.slice(0, Math.max(path.lastIndexOf("/"), 0))

/** The components a PR's changed files touch, sorted by title. */
export function changedComponents(files: string[], entries: IndexEntry[]): Component[] {
  const titles = new Set<string>()
  const byFolder = new Map<string, Set<string>>()
  for (const entry of entries) {
    const folder = dirname(repoPath(entry.importPath))
    byFolder.set(folder, (byFolder.get(folder) ?? new Set()).add(entry.title))
  }

  for (const file of files) {
    if (!file.startsWith("src/") || IGNORED.test(file)) continue
    const direct = entries.filter(
      (entry) =>
        repoPath(entry.importPath) === file ||
        (entry.componentPath && repoPath(entry.componentPath) === file),
    )
    if (direct.length > 0) {
      for (const entry of direct) titles.add(entry.title)
      continue
    }
    for (let folder = dirname(file); folder.includes("/"); folder = dirname(folder)) {
      const nearest = byFolder.get(folder)
      if (!nearest) {
        if (ROUTES.test(file)) break
        continue
      }
      if (nearest.size <= MAX_STORIES_PER_FOLDER) for (const title of nearest) titles.add(title)
      break
    }
  }

  return [...titles].sort().map((title) => {
    const ofTitle = entries.filter((entry) => entry.title === title)
    const entry = ofTitle.find((e) => e.type === "docs") ?? ofTitle[0]!
    return { title, id: entry.id, type: entry.type }
  })
}

/** The block's content: a link to each component the PR changes, or null when there are none. */
export function linksBlock(previewUrl: string, components: Component[]): string | null {
  if (components.length === 0) return null
  const base = previewUrl.replace(/\/$/, "")
  const lines = ["**Storybook** — components this PR changes:"]
  for (const { title, id, type } of components.slice(0, MAX_COMPONENTS))
    lines.push(`- [${title}](${base}/?path=/${type}/${id})`)
  const more = components.length - MAX_COMPONENTS
  if (more > 0) lines.push(`- …and ${more} more`)
  return renderBlock("storybook-links", lines.join("\n"))
}

/** Replaces the block, or adds it (see scripts/pr-description.ts); null removes it. */
export function withStorybookLinks(body: string, block: string | null): string {
  return withBlock(body, "storybook-links", block)
}

/** The workflow's env; not NodeJS.ProcessEnv, which the app's typings narrow. */
export type Env = Record<string, string | undefined>

export interface Deps {
  github: Octokit
  log: (message: string) => void
  /** Adds to the job summary (GITHUB_STEP_SUMMARY). */
  summary: (markdown: string) => void
  readFile: (path: string) => string
  sleep: (ms: number) => Promise<void>
}

function required(env: Env, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing required env var ${name}`)
  return value
}

function githubApi({ github: octokit }: Deps, repo: string) {
  const [owner = "", name = ""] = repo.split("/")
  const at = { owner, repo: name }
  return {
    pull: async (pr: number) => (await octokit.rest.pulls.get({ ...at, pull_number: pr })).data,
    /** The files the PR adds or changes (GitHub lists at most 3,000). */
    files: async (pr: number) =>
      (
        await octokit.paginate(octokit.rest.pulls.listFiles, {
          ...at,
          pull_number: pr,
          per_page: 100,
        })
      )
        .filter((file) => file.status !== "removed")
        .map((file) => file.filename),
    createDeployment: async (ref: string, pr: number) => {
      const { data } = await octokit.rest.repos.createDeployment({
        ...at,
        ref,
        environment: ENVIRONMENT,
        description: `Storybook for PR #${pr}`,
        auto_merge: false,
        // CI is still running; the preview is already built from tested code.
        required_contexts: [],
        transient_environment: true,
        production_environment: false,
        payload: { pr },
      })
      if (!("id" in data)) throw new Error(`GitHub didn't create the deployment: ${data.message}`)
      return data
    },
    deployments: async (ref: string) =>
      (
        await octokit.rest.repos.listDeployments({
          ...at,
          environment: ENVIRONMENT,
          ref,
          per_page: 100,
        })
      ).data,
    setStatus: (id: number, state: "success" | "inactive", environmentUrl?: string) =>
      octokit.rest.repos.createDeploymentStatus({
        ...at,
        deployment_id: id,
        state,
        environment: ENVIRONMENT,
        ...(environmentUrl && { environment_url: environmentUrl }),
        // Other PRs share the environment: only this PR's are marked inactive, below.
        auto_inactive: false,
      }),
  }
}

async function deploy(env: Env, deps: Deps): Promise<void> {
  const gh = githubApi(deps, required(env, "GITHUB_REPOSITORY"))
  const pr = Number(required(env, "PR_NUMBER"))
  const url = required(env, "PREVIEW_URL")
  // The branch, not the commit, is what ties a Deployment to the PR.
  const ref = (await gh.pull(pr)).head.ref
  const { id } = await gh.createDeployment(ref, pr)
  await gh.setStatus(id, "success", url)
  for (const old of await gh.deployments(ref))
    if (old.id !== id) await gh.setStatus(old.id, "inactive")
  deps.log(`Recorded ${url} as a ${ENVIRONMENT} deployment of ${ref}.`)
}

async function close(env: Env, deps: Deps): Promise<void> {
  const gh = githubApi(deps, required(env, "GITHUB_REPOSITORY"))
  const ref = (await gh.pull(Number(required(env, "PR_NUMBER")))).head.ref
  const deployments = await gh.deployments(ref)
  for (const { id } of deployments) await gh.setStatus(id, "inactive")
  deps.log(`Marked ${deployments.length} ${ENVIRONMENT} deployment(s) of ${ref} inactive.`)
}

async function link(env: Env, deps: Deps): Promise<void> {
  const gh = githubApi(deps, required(env, "GITHUB_REPOSITORY"))
  const pr = Number(required(env, "PR_NUMBER"))
  const index = JSON.parse(deps.readFile(required(env, "INDEX_FILE"))) as {
    entries: Record<string, IndexEntry>
  }
  const components = changedComponents(await gh.files(pr), Object.values(index.entries))
  const block = linksBlock(required(env, "PREVIEW_URL"), components)
  const target = { github: deps.github, repo: required(env, "GITHUB_REPOSITORY"), prNumber: pr }
  if (
    (await editPrBody(
      target,
      (body) => withStorybookLinks(body, block),
      "Storybook links",
      deps,
    )) === null
  )
    return
  deps.log(`Linked ${components.length} changed component(s) in the description.`)
  if (block) deps.summary(block.split("\n").slice(1, -1).join("\n"))
}

const COMMANDS = { deploy, link, close }

export async function main(argv: string[], env: Env, deps: Deps): Promise<number> {
  const command = COMMANDS[argv[0] as keyof typeof COMMANDS]
  if (!command) {
    deps.log("Usage: storybook-pr.ts deploy|link|close")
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

/** The github-script entry point; returns the exit code. */
export const run = ({ github, args }: { github: Octokit; args: string[] }): Promise<number> =>
  main(args, process.env, {
    github,
    log: (message) => process.stdout.write(`${message}\n`),
    summary: (markdown) => {
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`)
    },
    readFile: (path) => readFileSync(path, "utf8"),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  })

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { Octokit } = await import("@octokit/rest")
  const github = new Octokit({ auth: process.env.GITHUB_TOKEN })
  process.exitCode = await run({ github, args: process.argv.slice(2) })
}
