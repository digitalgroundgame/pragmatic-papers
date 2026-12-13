/**
 * Deploys an image GitHub Actions built to one of Coolify's Docker Image apps, staging or
 * production, and waits for Coolify to finish. .github/workflows/deploy-image.yml runs it
 * through actions/github-script (Node 24, no install) once the image is in GHCR:
 *
 *   run({ args: ["<image-tag>"] })
 *
 * Coolify's deploy request only takes an image tag for a PR's preview, so the app's own
 * tag is set first (`PATCH /applications/{uuid}`, needs `write`), then deployed
 * (`POST /deploy?uuid=…`, needs `deploy`). Each image keeps its own tag, the commit, so
 * Coolify's rollback list and a restart both stay on a known image.
 *
 * It then follows that deployment until Coolify reports it finished (the new container
 * passed its health check, so Payload has migrated) or failed (the old container keeps
 * serving), and exits 1 on anything but finished, so a failed deploy fails the run.
 * The GitHub Deployment is deployments.yml's: it waits for `/next/version` to name the
 * commit, as it does for an image Coolify builds.
 *
 * Without COOLIFY_DASHBOARD_URL, COOLIFY_API_TOKEN and COOLIFY_APP_UUID it does nothing.
 */
import { pathToFileURL } from "node:url"

/** The workflow's env; not NodeJS.ProcessEnv, which the app's typings narrow. */
export type Env = Record<string, string | undefined>

export interface Config {
  coolifyUrl: string
  coolifyToken: string
  appUuid: string
  /** What the app deploys, for the log: "staging" or "production". */
  target: string
}

export interface Deps {
  fetch: typeof fetch
  sleep: (ms: number) => Promise<void>
  now: () => number
  log: (message: string) => void
}

export interface Timing {
  pollMs: number
  /**
   * How long the deploy may take: pulling the image, then the health check's start
   * period (300 s) and retries while Payload migrates.
   */
  timeoutMs: number
}

export const TIMING: Timing = { pollMs: 15_000, timeoutMs: 30 * 60_000 }

/** Coolify's statuses that end a deployment, and whether each one succeeded. */
const FINAL: Record<string, boolean> = {
  finished: true,
  failed: false,
  "cancelled-by-user": false,
}

/** An image tag Coolify and Docker accept: what deploy-image.yml pushes. */
export const TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/

/** HTTP 4xx other than rate limits: retrying won't help. */
export class FatalHttpError extends Error {
  // A plain field, not a constructor parameter property: Node's type stripping rejects those.
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Returns null when Coolify isn't set up for this run, which isn't an error. */
export function readConfig(env: Env): Config | null {
  // The server's base URL; a value saved with the API path on the end works too.
  const coolifyUrl =
    env.COOLIFY_DASHBOARD_URL?.trim()
      .replace(/\/+$/, "")
      .replace(/\/api(\/v1)?$/, "") ?? ""
  const coolifyToken = env.COOLIFY_API_TOKEN?.trim() ?? ""
  const appUuid = env.COOLIFY_APP_UUID?.trim() ?? ""
  if (!coolifyUrl || !coolifyToken || !appUuid) return null
  return { coolifyUrl, coolifyToken, appUuid, target: env.TARGET?.trim() || "the app" }
}

export interface CoolifyApi {
  setTag: (tag: string) => Promise<unknown>
  /** Queues the app's deployment and returns its UUID. */
  deploy: () => Promise<string>
  /** The deployment's status; undefined while Coolify can't read it yet. */
  status: (uuid: string) => Promise<string | undefined>
}

export function coolify(deps: Pick<Deps, "fetch">, config: Config): CoolifyApi {
  const call = async <T>(path: string, method = "GET", body?: unknown): Promise<T> => {
    const url = `${config.coolifyUrl}/api/v1${path}`
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${config.coolifyToken}`,
    }
    if (body !== undefined) headers["Content-Type"] = "application/json"
    const res = await deps.fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) {
      const message = `${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 500)}`
      if (res.status >= 400 && res.status < 500 && res.status !== 429)
        throw new FatalHttpError(message, res.status)
      throw new Error(message)
    }
    return (await res.json()) as T
  }
  const app = encodeURIComponent(config.appUuid)

  return {
    setTag: (tag: string) =>
      call<unknown>(`/applications/${app}`, "PATCH", { docker_registry_image_tag: tag }),
    deploy: async () => {
      const query = new URLSearchParams({ uuid: config.appUuid })
      const body = await call<{ deployments?: { message?: string; deployment_uuid?: string }[] }>(
        `/deploy?${query}`,
        "POST",
      )
      const [queued] = body.deployments ?? []
      if (!queued?.deployment_uuid)
        throw new Error(
          `Coolify didn't queue a deployment: ${queued?.message ?? JSON.stringify(body)}`,
        )
      return queued.deployment_uuid
    },
    status: async (uuid) => {
      try {
        return (await call<{ status?: string }>(`/deployments/${encodeURIComponent(uuid)}`)).status
      } catch (err) {
        // Coolify hands back the UUID before it can read the deployment by it.
        if (err instanceof FatalHttpError && err.status === 404) return undefined
        throw err
      }
    },
  }
}

export async function deployImage(
  deps: Deps,
  config: Config,
  tag: string,
  timing: Timing = TIMING,
): Promise<void> {
  const api = coolify(deps, config)
  await api.setTag(tag)
  deps.log(`Set ${config.target}'s image tag to ${tag}.`)
  const uuid = await api.deploy()
  deps.log(`Coolify queued deployment ${uuid}.`)

  const deadline = deps.now() + timing.timeoutMs
  let last: string | undefined
  for (;;) {
    let status: string | undefined
    try {
      status = await api.status(uuid)
    } catch (err) {
      if (err instanceof FatalHttpError) throw err
      deps.log(`Coolify poll failed, retrying: ${(err as Error).message}`)
    }
    if (status && status !== last) {
      deps.log(`Coolify: ${status}`)
      last = status
    }
    if (status && status in FINAL) {
      if (FINAL[status]) return
      throw new Error(
        `Coolify's deployment of ${tag} to ${config.target} ended ${status}; the previous ` +
          "container keeps serving. Its log is under the app's Deployments in Coolify.",
      )
    }
    if (deps.now() + timing.pollMs > deadline) {
      throw new Error(
        `Coolify's deployment of ${tag} to ${config.target} hadn't finished after ` +
          `${timing.timeoutMs / 60_000} min (last status: ${last ?? "unknown"}).`,
      )
    }
    await deps.sleep(timing.pollMs)
  }
}

const defaultDeps: Deps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  log: (message) => process.stdout.write(`${message}\n`),
}

export async function main(argv: string[], env: Env, deps: Deps, timing = TIMING): Promise<number> {
  const [tag] = argv
  if (!tag || argv.length !== 1 || !TAG_PATTERN.test(tag)) {
    deps.log("Usage: coolify-image-deploy.ts <image-tag>")
    return 2
  }
  const config = readConfig(env)
  if (!config) {
    deps.log(
      "Coolify isn't configured for this run (COOLIFY_DASHBOARD_URL, COOLIFY_API_TOKEN, COOLIFY_APP_UUID); skipping.",
    )
    return 0
  }
  try {
    await deployImage(deps, config, tag, timing)
    deps.log(`${tag} is live on ${config.target}.`)
    return 0
  } catch (err) {
    deps.log(`::error::${(err as Error).message}`)
    return 1
  }
}

/** The github-script entry point; returns the exit code. */
export const run = ({ args }: { args: string[] }): Promise<number> =>
  main(args, process.env, defaultDeps)

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run({ args: process.argv.slice(2) })
}
