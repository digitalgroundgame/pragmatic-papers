/**
 * Deploys a PR's preview on Coolify and mirrors it into a GitHub Deployment, so the PR
 * shows the preview's state and a "View deployment" link to it. Coolify never tells
 * GitHub about previews itself: it only posts a PR comment
 * (https://github.com/coollabsio/coolify/issues/9583). Runs through actions/github-script,
 * which hands it an authenticated Octokit (no install needed).
 *
 * Previews run on Coolify's **preview** app, a "Docker Image" application that never
 * builds anything itself. .github/workflows/playwright.yml builds the image and deploys
 * it, and .github/workflows/preview-image.yml removes it when the PR closes:
 *
 *   run({ github, args: ["deploy", "<image-tag>"] })   # deploy that image as the PR's preview
 *   run({ github, args: ["close", "--delete-preview"] })
 *
 * `deploy <image-tag>` asks Coolify to deploy the tag as PR n's preview (creating the
 * preview on its first deploy), then follows that deployment, not the newest one it
 * can find for the commit. `close --delete-preview` also removes the preview from
 * Coolify, which nothing else does for an image application (there's no GitHub App
 * watching the PR), and fails if the preview still answers a few minutes later. Both need a token with the `deploy` and `write` abilities.
 *
 * The fallback, previews the staging app builds itself on its GitHub App's webhook
 * (dockerfiles/README.md, "Falling back to Coolify-built previews"), is followed by the
 * same two workflows, without an image:
 *
 *   run({ github, args: ["deploy"] })   # PR opened, reopened or pushed
 *   run({ github, args: ["close"] })    # PR closed or merged
 *
 * There `deploy` waits for Coolify to queue a preview for the PR's head commit, then
 * creates a Deployment for the PR's branch in the "Preview" environment and copies
 * Coolify's status onto it until the build finishes. playwright.yml only runs it on PRs
 * Coolify previews (its plan); a PR Coolify doesn't build gets no Deployment.
 * `close` marks all of the PR's preview Deployments inactive, since Coolify tears the
 * preview down.
 *
 * Either way the branch (not the commit SHA) is the Deployment's ref, which is what ties
 * it to the PR, and once a preview is live the PR's older preview Deployments are marked
 * inactive. Without the Coolify settings the script does nothing.
 *
 * Before deploying an image, `deploy` makes sure the preview app's `/staging-media`
 * mount (staging's media folder, which start.sh copies from) is shared with every
 * preview. Coolify appends `-pr-<n>` to a mount's host path for a preview unless the
 * mount's PR suffix is off, and its UI only offers that switch to git-based apps, so a
 * preview would otherwise mount a new, empty folder. A failure here is only a warning.
 *
 * Once a preview is live, `deploy` also sets the Preview link on the links line at
 * the top of the PR's description, so reviewers needn't scroll down to the
 * Deployments box; `close` removes it. The line and the other blocks CI keeps
 * there are described in scripts/pr-description.ts. A failed edit is only a warning.
 *
 * `node scripts/preview-deployment.ts <command>` runs it locally, with GITHUB_TOKEN.
 */

import type { Octokit } from "@octokit/rest"

import { type PrTarget, setPrLink } from "./pr-description.ts"
import { isMain } from "./is-main.ts"

export const ENVIRONMENT = "Preview"
export const DEFAULT_PREVIEW_URL_TEMPLATE = "https://pr-{{pr_id}}.pragmaticpapers.com"

export interface Config {
  repo: string
  pr: number
  headRef: string
  headSha: string
  /** Ignore Coolify deploys queued before this (epoch ms); see readConfig. */
  since?: number
  coolifyUrl: string
  coolifyToken: string
  coolifyAppUuid: string
  previewUrlTemplate: string
}

/** What `deploy` and `close` do on top of mirroring, for an image-built preview. */
export interface ImageOptions {
  /** The image tag to deploy as the PR's preview. */
  dockerTag?: string
  /** Remove the PR's preview from Coolify. */
  deletePreview?: boolean
}

/** One row of Coolify's `GET /api/v1/deployments/applications/{uuid}`. */
export interface CoolifyDeployment {
  deployment_uuid: string
  pull_request_id: number
  commit: string
  status: string
  deployment_url?: string | null
  created_at?: string
}

/** The container path start.sh copies staging's media from (its STAGING_MEDIA_DIR). */
export const STAGING_MEDIA_MOUNT = "/staging-media"

/** One of Coolify's `file_storages` from `GET /api/v1/applications/{uuid}/storages`. */
export interface CoolifyFileStorage {
  uuid: string
  mount_path: string
  fs_path?: string
  is_preview_suffix_enabled?: boolean | null
}

/** The workflow's env; not NodeJS.ProcessEnv, which the app's typings narrow. */
export type Env = Record<string, string | undefined>

export type GithubState =
  "pending" | "queued" | "in_progress" | "success" | "failure" | "error" | "inactive"

export interface Deps {
  github: Octokit
  /** For Coolify and the preview itself. */
  fetch: typeof fetch
  sleep: (ms: number) => Promise<void>
  now: () => number
  log: (message: string) => void
}

export interface Timing {
  /** How often Coolify is polled. */
  pollMs: number
  /** How long to wait for Coolify to queue a preview for the commit. */
  queueTimeoutMs: number
  /** How long the build may take once queued. */
  buildTimeoutMs: number
  /** How long a deleted preview may keep answering before `close` fails. */
  removalTimeoutMs: number
}

export const TIMING: Timing = {
  pollMs: 15_000,
  queueTimeoutMs: 10 * 60_000,
  buildTimeoutMs: 45 * 60_000,
  removalTimeoutMs: 5 * 60_000,
}

const COOLIFY_STATES: Record<string, { state: GithubState; description: string }> = {
  queued: { state: "queued", description: "Queued in Coolify" },
  in_progress: { state: "in_progress", description: "Building in Coolify" },
  finished: { state: "success", description: "Preview is live" },
  failed: { state: "failure", description: "Coolify build failed" },
  "cancelled-by-user": { state: "inactive", description: "Cancelled in Coolify" },
}

/** The GitHub state for a Coolify status, or null for one it doesn't know. */
export function toGithubState(status: string): { state: GithubState; description: string } | null {
  return COOLIFY_STATES[status] ?? null
}

/** The line's link to the live preview, naming the commit it runs. */
export function previewLink(url: string, sha: string): string {
  return `[Preview](${url}) at \`${sha.slice(0, 7)}\``
}

export function isFinal(state: GithubState): boolean {
  return state !== "queued" && state !== "in_progress"
}

/** Coolify's own preview URL template syntax, so the same value works in both. */
export function previewUrl(template: string, pr: number): string {
  return template.replaceAll("{{pr_id}}", String(pr))
}

/**
 * Coolify lists newest first, so the first match is the latest deploy of the
 * commit. Deploys queued before `since` belong to an earlier event.
 */
export function findDeployment(
  deployments: CoolifyDeployment[],
  pr: number,
  sha: string,
  since?: number,
): CoolifyDeployment | undefined {
  return deployments.find(
    (d) =>
      Number(d.pull_request_id) === pr &&
      d.commit === sha &&
      !(since && d.created_at && Date.parse(d.created_at) < since),
  )
}

/** Allowance for clock skew between GitHub and the Coolify server. */
export const CLOCK_SKEW_MS = 2 * 60_000

/**
 * Reads the workflow's environment. Returns null when the Coolify settings are
 * missing, which means "not set up here" rather than an error.
 */
export function readConfig(env: Env): Config | null {
  // The server's base URL; a value saved with the API path on the end works too.
  const coolifyUrl =
    env.COOLIFY_DASHBOARD_URL?.trim()
      .replace(/\/+$/, "")
      .replace(/\/api(\/v1)?$/, "") ?? ""
  const coolifyToken = env.COOLIFY_API_TOKEN?.trim() ?? ""
  const coolifyAppUuid = env.COOLIFY_PREVIEW_APP_UUID?.trim() ?? ""
  if (!coolifyUrl || !coolifyToken || !coolifyAppUuid) return null

  const required = (name: string): string => {
    const value = env[name]?.trim()
    if (!value) throw new Error(`Missing required env var ${name}`)
    return value
  }
  const pr = Number(required("PR_NUMBER"))
  if (!Number.isInteger(pr) || pr <= 0)
    throw new Error(`PR_NUMBER must be a PR number, got "${env.PR_NUMBER}"`)

  return {
    repo: required("GITHUB_REPOSITORY"),
    pr,
    headRef: required("HEAD_REF"),
    headSha: required("HEAD_SHA"),
    // When the PR was last pushed or reopened. Reopening at the same commit
    // would otherwise match the deploy from before the PR was closed.
    since: env.EVENT_AT ? Date.parse(env.EVENT_AT) - CLOCK_SKEW_MS || undefined : undefined,
    coolifyUrl,
    coolifyToken,
    coolifyAppUuid,
    previewUrlTemplate: env.PREVIEW_URL_TEMPLATE?.trim() || DEFAULT_PREVIEW_URL_TEMPLATE,
  }
}

/** HTTP 4xx other than rate limits: retrying won't help. */
export class FatalHttpError extends Error {
  // A plain field, not a constructor parameter property: the workflows run this file
  // under Node's type stripping, which rejects parameter properties.
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  deps: Pick<Deps, "fetch">,
  url: string,
  init: RequestInit & { token: string },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${init.token}`,
  }
  if (init.body) headers["Content-Type"] = "application/json"

  const res = await deps.fetch(url, { method: init.method, body: init.body, headers })
  if (!res.ok) {
    const text = (await res.text()).slice(0, 500)
    const message = `${init.method ?? "GET"} ${url} → ${res.status}: ${text}`
    if (res.status >= 400 && res.status < 500 && res.status !== 429)
      throw new FatalHttpError(message, res.status)
    throw new Error(message)
  }
  return (await res.json()) as T
}

interface Status {
  state: GithubState
  description: string
  environment_url?: string
}

export interface GithubApi {
  createDeployment: (description: string) => Promise<{ id: number; sha: string }>
  setStatus: (id: number, status: Status) => Promise<unknown>
  listDeployments: () => Promise<{ id: number }[]>
  latestState: (id: number) => Promise<GithubState | undefined>
}

export function githubApi({ github: octokit }: Pick<Deps, "github">, config: Config): GithubApi {
  const [owner = "", repo = ""] = config.repo.split("/")
  const at = { owner, repo }

  return {
    createDeployment: async (description: string) => {
      const { data } = await octokit.rest.repos.createDeployment({
        ...at,
        ref: config.headRef,
        environment: ENVIRONMENT,
        description,
        auto_merge: false,
        // Coolify builds regardless of CI, so don't wait on (or fail for) checks.
        required_contexts: [],
        transient_environment: true,
        production_environment: false,
        payload: { pr: config.pr },
      })
      // A 202 (merging the base branch in) has no Deployment; auto_merge is off, so it's unexpected.
      if (!("id" in data)) throw new Error(`GitHub created no Deployment: ${data.message ?? ""}`)
      return { id: data.id, sha: data.sha }
    },
    setStatus: (id, status) =>
      octokit.rest.repos.createDeploymentStatus({
        ...at,
        deployment_id: id,
        ...status,
        environment: ENVIRONMENT,
        // Deployments are transient, and other PRs share the environment:
        // this PR's older ones are marked inactive by hand instead.
        auto_inactive: false,
      }),
    listDeployments: async () =>
      (
        await octokit.rest.repos.listDeployments({
          ...at,
          environment: ENVIRONMENT,
          ref: config.headRef,
          per_page: 100,
        })
      ).data,
    latestState: async (id: number) => {
      const { data } = await octokit.rest.repos.listDeploymentStatuses({
        ...at,
        deployment_id: id,
        per_page: 1,
      })
      return data[0]?.state
    },
  }
}

const defaultDeps: Omit<Deps, "github"> = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  log: (message) => process.stdout.write(`${message}\n`),
}

const prTarget = (deps: Deps, config: Config): PrTarget => ({
  github: deps.github,
  repo: config.repo,
  prNumber: config.pr,
})

export interface CoolifyApi {
  listDeployments: () => Promise<CoolifyDeployment[]>
  getDeployment: (uuid: string) => Promise<CoolifyDeployment | undefined>
  /** Queues `tag` as the PR's preview and returns the deployment's UUID. */
  deployImage: (tag: string) => Promise<string>
  /** Removes the PR's preview; false when it was already gone. */
  deletePreview: () => Promise<boolean>
  listFileStorages: () => Promise<CoolifyFileStorage[]>
  /** Has previews mount the storage's own host path, without `-pr-<n>`. */
  sharePath: (storageUuid: string) => Promise<void>
}

export function coolify(deps: Deps, config: Config): CoolifyApi {
  const api = `${config.coolifyUrl}/api/v1`
  const app = encodeURIComponent(config.coolifyAppUuid)
  const call = <T>(path: string, method = "GET", body?: unknown) =>
    request<T>(deps, `${api}${path}`, {
      method,
      token: config.coolifyToken,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })

  return {
    listDeployments: async () => {
      const body = await call<{ deployments: CoolifyDeployment[] }>(
        `/deployments/applications/${app}?take=50`,
      )
      return body.deployments ?? []
    },
    getDeployment: async (uuid) => {
      try {
        return await call<CoolifyDeployment>(`/deployments/${encodeURIComponent(uuid)}`)
      } catch (err) {
        // Coolify hands back the UUID before the deployment can be read by it, so the
        // first polls can 404. Not found yet, not fatal: poll() retries until its
        // deadline. A bad token or app UUID has already failed the deploy request.
        if (err instanceof FatalHttpError && err.status === 404) return undefined
        throw err
      }
    },
    deployImage: async (tag) => {
      // POST: current Coolify answers GET /deploy with "use POST". It reads the
      // parameters from the query string either way.
      const query = new URLSearchParams({
        uuid: config.coolifyAppUuid,
        pr: String(config.pr),
        docker_tag: tag,
      })
      const body = await call<{ deployments?: { message?: string; deployment_uuid?: string }[] }>(
        `/deploy?${query}`,
        "POST",
      )
      const [queued] = body.deployments ?? []
      if (!queued?.deployment_uuid) {
        throw new Error(`Coolify didn't queue ${tag}: ${queued?.message ?? JSON.stringify(body)}`)
      }
      return queued.deployment_uuid
    },
    deletePreview: async () => {
      try {
        await call<unknown>(`/applications/${app}/previews/${config.pr}`, "DELETE")
        return true
      } catch (err) {
        if (err instanceof FatalHttpError && err.status === 404) return false
        throw err
      }
    },
    listFileStorages: async () => {
      const body = await call<{ file_storages?: CoolifyFileStorage[] }>(
        `/applications/${app}/storages`,
      )
      return body.file_storages ?? []
    },
    sharePath: async (storageUuid) => {
      // Only the flag is sent, so Coolify saves it without writing anything on the server.
      await call<unknown>(`/applications/${app}/storages`, "PATCH", {
        uuid: storageUuid,
        type: "file",
        is_preview_suffix_enabled: false,
      })
    },
  }
}

/**
 * Turns off the PR suffix on the `/staging-media` mount, so previews mount staging's
 * media folder rather than an empty `<path>-pr-<n>`. Never fails the deploy: without
 * staging's media the preview still runs, with broken images, and start.sh says so.
 */
export async function shareStagingMedia(deps: Deps, api: CoolifyApi): Promise<void> {
  try {
    const mount = (await api.listFileStorages()).find(
      (s) => s.mount_path.replace(/\/+$/, "") === STAGING_MEDIA_MOUNT,
    )
    if (!mount) {
      deps.log(
        `::warning::The preview app has no ${STAGING_MEDIA_MOUNT} mount, so previews get none of staging's media. See dockerfiles/README.md.`,
      )
      return
    }
    if (mount.is_preview_suffix_enabled === false) return
    await api.sharePath(mount.uuid)
    deps.log(
      `Turned off the PR suffix on ${STAGING_MEDIA_MOUNT}, so previews share staging's media.`,
    )
  } catch (err) {
    deps.log(
      `::warning::Couldn't check the ${STAGING_MEDIA_MOUNT} mount's PR suffix: ${(err as Error).message}`,
    )
  }
}

/** Marks every preview Deployment for the PR's branch inactive, except `keep`. */
export async function deactivate(deps: Deps, config: Config, keep?: number): Promise<number> {
  const gh = githubApi(deps, config)
  let count = 0
  for (const { id } of await gh.listDeployments()) {
    if (id === keep) continue
    if ((await gh.latestState(id)) === "inactive") continue
    await gh.setStatus(id, { state: "inactive", description: "Superseded or closed" })
    count++
  }
  return count
}

/**
 * Polls Coolify with `find` until it returns the deploy. A failed poll is retried
 * until the deadline; a 4xx (bad token, wrong app UUID) is thrown at once.
 */
async function poll(
  deps: Deps,
  timing: Timing,
  deadline: number,
  find: () => Promise<CoolifyDeployment | undefined>,
): Promise<CoolifyDeployment | undefined> {
  for (;;) {
    try {
      const found = await find()
      if (found) return found
    } catch (err) {
      if (err instanceof FatalHttpError) throw err
      deps.log(`Coolify poll failed, retrying: ${(err as Error).message}`)
    }
    if (deps.now() + timing.pollMs > deadline) return undefined
    await deps.sleep(timing.pollMs)
  }
}

export async function deploy(
  deps: Deps,
  config: Config,
  timing: Timing = TIMING,
  { dockerTag }: ImageOptions = {},
): Promise<void> {
  const short = config.headSha.slice(0, 7)
  const api = coolify(deps, config)
  let find = async () =>
    findDeployment(await api.listDeployments(), config.pr, config.headSha, config.since)
  if (dockerTag) {
    await shareStagingMedia(deps, api)
    const uuid = await api.deployImage(dockerTag)
    deps.log(`Coolify queued ${dockerTag} as PR #${config.pr}'s preview (deployment ${uuid}).`)
    find = () => api.getDeployment(uuid)
  }

  let current = await poll(deps, timing, deps.now() + timing.queueTimeoutMs, find)
  if (!current) {
    deps.log(
      `Coolify didn't queue a preview for PR #${config.pr} at ${short} within ${timing.queueTimeoutMs / 60_000} min. ` +
        "Previews may be off for this PR's base branch; no Deployment created.",
    )
    return
  }

  const gh = githubApi(deps, config)
  const deployment = await gh.createDeployment(`Coolify preview for PR #${config.pr}`)
  if (deployment.sha !== config.headSha) {
    // The branch moved on between the push and now; the newer push's run owns it.
    await gh.setStatus(deployment.id, { state: "inactive", description: "Branch moved on" })
    deps.log(
      `Branch ${config.headRef} is at ${deployment.sha.slice(0, 7)}, not ${short}; leaving it to that run.`,
    )
    return
  }

  const environmentUrl = previewUrl(config.previewUrlTemplate, config.pr)
  const buildDeadline = deps.now() + timing.buildTimeoutMs
  let posted: string | undefined
  for (;;) {
    const mapped = toGithubState(current.status) ?? {
      state: "in_progress" as const,
      description: `Coolify status: ${current.status}`,
    }
    if (mapped.state !== posted) {
      // No log_url: statuses are public on this repo, and it would publish the
      // Coolify dashboard's address on every PR.
      await gh.setStatus(deployment.id, {
        ...mapped,
        ...(mapped.state === "success" && { environment_url: environmentUrl }),
      })
      posted = mapped.state
      deps.log(`Deployment ${deployment.id}: ${mapped.state} (Coolify: ${current.status})`)
    }

    if (isFinal(mapped.state)) {
      if (mapped.state === "success") {
        const n = await deactivate(deps, config, deployment.id)
        if (n) deps.log(`Marked ${n} older preview deployment(s) inactive.`)
        await setPrLink(
          prTarget(deps, config),
          "Preview",
          previewLink(environmentUrl, config.headSha),
          deps,
        )
      }
      return
    }

    if (deps.now() + timing.pollMs > buildDeadline) {
      await gh.setStatus(deployment.id, {
        state: "error",
        description: `No result from Coolify after ${timing.buildTimeoutMs / 60_000} min`,
      })
      deps.log("Timed out waiting for the Coolify build.")
      return
    }
    await deps.sleep(timing.pollMs)
    // The deploy was seen already, so a missing row now means Coolify pruned
    // it; keep the last known state and let the build deadline end the wait.
    current = (await poll(deps, timing, deps.now(), find)) ?? current
  }
}

/**
 * Whether our app still answers at `url`. Asks for a path no page has, so neither
 * Cloudflare's cache nor a page answers for it: our app replies with its own 404, which
 * carries Next's `X-Powered-By`, while a removed preview gets Coolify's proxy or no answer.
 */
export async function previewAnswers(deps: Deps, url: string): Promise<boolean> {
  try {
    const response = await deps.fetch(`${url}/__preview-removed-check-${deps.now()}`, {
      method: "HEAD",
      redirect: "manual",
      // A host that never answers counts as gone rather than stalling the caller.
      signal: AbortSignal.timeout(10_000),
    })
    return response.headers.get("x-powered-by")?.includes("Next.js") ?? false
  } catch {
    return false
  }
}

export async function close(
  deps: Deps,
  config: Config,
  { deletePreview }: ImageOptions = {},
  timing: Timing = TIMING,
): Promise<void> {
  if (deletePreview) {
    const deleted = await coolify(deps, config).deletePreview()
    deps.log(
      deleted
        ? `Asked Coolify to remove PR #${config.pr}'s preview.`
        : `Coolify has no preview for PR #${config.pr}.`,
    )
  }
  const n = await deactivate(deps, config)
  deps.log(`Marked ${n} preview deployment(s) for PR #${config.pr} inactive.`)
  await setPrLink(prTarget(deps, config), "Preview", null, deps)
  if (!deletePreview) return

  // Coolify can accept the delete, or say it has no such preview, and leave the container
  // running. The preview then outlives its database, which the next preview build drops,
  // and every request to it fails. Check that it actually stopped answering.
  const url = previewUrl(config.previewUrlTemplate, config.pr)
  const deadline = deps.now() + timing.removalTimeoutMs
  while (await previewAnswers(deps, url)) {
    if (deps.now() + timing.pollMs > deadline) {
      throw new Error(
        `PR #${config.pr}'s preview still answers at ${url} ${timing.removalTimeoutMs / 60_000} min ` +
          "after asking Coolify to remove it. Delete it by hand in Coolify.",
      )
    }
    await deps.sleep(timing.pollMs)
  }
  deps.log(`PR #${config.pr}'s preview no longer answers at ${url}.`)
}

export async function main(argv: string[], env: Env, deps: Deps): Promise<number> {
  const [mode, arg] = argv
  const options: ImageOptions | null =
    mode === "deploy" && !arg?.startsWith("-")
      ? { dockerTag: arg }
      : mode === "close" && (arg === undefined || arg === "--delete-preview")
        ? { deletePreview: arg === "--delete-preview" }
        : null
  if (!options) {
    deps.log("Usage: preview-deployment.ts deploy [image-tag] | close [--delete-preview]")
    return 2
  }
  try {
    const config = readConfig(env)
    if (!config) {
      deps.log(
        "Coolify isn't configured for this run (COOLIFY_DASHBOARD_URL, COOLIFY_API_TOKEN, COOLIFY_PREVIEW_APP_UUID); skipping.",
      )
      return 0
    }
    await (mode === "deploy" ? deploy(deps, config, TIMING, options) : close(deps, config, options))
    return 0
  } catch (err) {
    deps.log(`::error::${(err as Error).message}`)
    return 1
  }
}

/** The github-script entry point; returns the exit code. */
export const run = ({ github, args }: { github: Octokit; args: string[] }): Promise<number> =>
  main(args, process.env, { ...defaultDeps, github })

if (isMain(import.meta.url)) {
  const { Octokit } = await import("@octokit/rest")
  const github = new Octokit({ auth: process.env.GITHUB_TOKEN })
  process.exitCode = await run({ github, args: process.argv.slice(2) })
}
