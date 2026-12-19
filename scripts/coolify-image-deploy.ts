/**
 * Has staging's or production's Coolify app deploy the image GitHub Actions just pushed,
 * and waits for Coolify to finish. .github/workflows/deploy-image.yml runs it through
 * actions/github-script (Node 24, no install) once the image is in GHCR:
 *
 *   run({ args: ["<image>", "<tag>"] })   // e.g. ghcr.io/org/pragmatic-papers-staging dev-0123456789ab
 *
 * It reads the app's build pack first, so either kind of app works and moving from one to
 * the other needs no change here:
 *
 *   - `dockerfile`: the existing app, pointed at dockerfiles/ghcr/<environment>.Dockerfile,
 *     a FROM line naming the branch's tag. Coolify builds Dockerfile apps with `--pull`, so
 *     its build is a pull of the image the workflow pushed. The deploy request
 *     (`POST /deploy?uuid=…&force=true`) forces that build: otherwise Coolify skips it when
 *     it already has an image for the commit, such as one it built itself before the switch.
 *   - `dockerimage`: a Docker Image app. Coolify's deploy request takes an image tag only
 *     for a PR's preview, so the app's own tag is set to this commit's
 *     (`PATCH /applications/{uuid}`, needs `write`), then deployed.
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

/** The fields of Coolify's `GET /applications/{uuid}` this reads. */
export interface CoolifyApp {
  build_pack?: string
  docker_registry_image_name?: string | null
}

export interface CoolifyApi {
  app: () => Promise<CoolifyApp>
  setTag: (tag: string) => Promise<unknown>
  /** Queues the app's deployment and returns the deployment's UUID. */
  deploy: (force: boolean) => Promise<string>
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
    app: () => call<CoolifyApp>(`/applications/${app}`),
    setTag: (tag) =>
      call<unknown>(`/applications/${app}`, "PATCH", { docker_registry_image_tag: tag }),
    deploy: async (force) => {
      const query = new URLSearchParams({ uuid: config.appUuid })
      if (force) query.set("force", "true")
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

/** An image tag Docker accepts: what deploy-image.yml pushes. */
export const TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/

/**
 * Points the app at this build's image the way its build pack needs, and returns whether
 * the deploy must force a build.
 */
export async function prepare(
  deps: Deps,
  api: CoolifyApi,
  config: Config,
  image: string,
  tag: string,
): Promise<boolean> {
  const { build_pack: pack, docker_registry_image_name: name } = await api.app()
  if (pack === "dockerfile") {
    deps.log(`${config.target} is a Dockerfile app: forcing its build, which pulls the image.`)
    return true
  }
  if (pack === "dockerimage") {
    // A Docker Image app set up for another package would run that one's image.
    if (name && name !== image)
      throw new Error(
        `${config.target}'s Docker Image app runs ${name}, not ${image}; change its image in Coolify.`,
      )
    await api.setTag(tag)
    deps.log(`${config.target} is a Docker Image app: set its tag to ${tag}.`)
    return false
  }
  throw new Error(
    `${config.target}'s Coolify app has build pack "${pack ?? "unknown"}"; ` +
      "deploy-image.yml deploys only to a Dockerfile app or a Docker Image app.",
  )
}

export async function deployImage(
  deps: Deps,
  config: Config,
  image: string,
  tag: string,
  timing: Timing = TIMING,
): Promise<void> {
  const api = coolify(deps, config)
  const force = await prepare(deps, api, config, image, tag)
  const uuid = await api.deploy(force)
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
        `Coolify's deployment to ${config.target} ended ${status}; the previous ` +
          "container keeps serving. Its log is under the app's Deployments in Coolify.",
      )
    }
    if (deps.now() + timing.pollMs > deadline) {
      throw new Error(
        `Coolify's deployment to ${config.target} hadn't finished after ` +
          `${timing.timeoutMs / 60_000} min (last status: ${last ?? "unknown"}).`,
      )
    }
    await deps.sleep(timing.pollMs)
  }
}

export const defaultDeps: Deps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  log: (message) => process.stdout.write(`${message}\n`),
}

export async function main(argv: string[], env: Env, deps: Deps, timing = TIMING): Promise<number> {
  const [image, tag] = argv
  if (argv.length !== 2 || !image?.includes("/") || !tag || !TAG_PATTERN.test(tag)) {
    deps.log("Usage: coolify-image-deploy.ts <image> <tag>")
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
    await deployImage(deps, config, image, tag, timing)
    deps.log(`${image}:${tag} is live on ${config.target}.`)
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
