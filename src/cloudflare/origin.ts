/**
 * The Cloudflare Worker's fetch handler, around OpenNext's. The Worker is built without
 * `src/app/(payload)`, so whatever only Coolify serves goes there, at `ORIGIN_URL`:
 *
 * - the admin panel and Payload's REST/GraphQL API, media files (`/api/media/file/…`)
 *   included;
 * - `/_next/static/…` files the Worker's assets don't have, which are the admin panel's
 *   (Cloudflare serves the Worker's own assets before the Worker runs);
 * - the routes under `/next/` that act on the Coolify deployment (`ORIGIN_ROUTES`): its
 *   version and migrations, which the deploy workflows wait on, and the purge, warm-up
 *   and seed it runs;
 * - link preview cards drawn with `next/og` (`ORIGIN_PATTERNS`), which the Worker build
 *   leaves out (`COOLIFY_ONLY` in scripts/build-worker.mjs) to keep its WebAssembly out of
 *   the bundle;
 * - next/image's reads of those media files, which OpenNext makes through the `ASSETS`
 *   binding rather than over HTTP.
 *
 * It also points Payload at Hyperdrive, when the Worker has the binding.
 */

/** The Worker's bindings and variables that this module reads. */
export interface WorkerEnv {
  ASSETS: { fetch: (input: Request | URL | string) => Promise<Response> }
  HYPERDRIVE?: { connectionString: string }
  /** Where the admin panel and Payload's API are served: the Coolify deployment. */
  ORIGIN_URL?: string
  /**
   * "true" where people sign in to the admin at `ORIGIN_URL` rather than at the Worker's own
   * hostname, as on staging.
   */
  ADMIN_AT_ORIGIN?: string
}

export interface WorkerHandler<Env extends WorkerEnv = WorkerEnv> {
  fetch(request: Request, env: Env, ctx: unknown): Promise<Response>
}

const ORIGIN_PREFIXES = ["/admin/", "/api/", "/_next/static/"]

/** The `/next/` routes that answer for Coolify, wherever the site's hostname points. */
export const ORIGIN_ROUTES = [
  "/next/version",
  "/next/migrations",
  "/next/purge-edge",
  "/next/warm-worker",
  "/next/seed",
]

/** Routes with a dynamic segment that only Coolify serves. */
export const ORIGIN_PATTERNS = [
  /^\/next\/whip-counts\/[^/]+\/image$/,
  /^\/next\/interactives\/[^/]+\/image$/,
]

/** Whether a request, by its path or URL, goes to the origin. */
export function isOriginPath(target: string | URL): boolean {
  const { pathname } = typeof target === "string" ? new URL(target, "http://worker") : target
  return (
    pathname === "/admin" ||
    ORIGIN_ROUTES.includes(pathname) ||
    ORIGIN_PATTERNS.some((pattern) => pattern.test(pathname)) ||
    ORIGIN_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  )
}

/** The same request, sent to the origin instead. Redirects come back to the browser. */
export function toOrigin(request: Request, origin: string): Request {
  const url = new URL(request.url)
  const target = new URL(url.pathname + url.search, origin)
  const forwarded = new Request(target, request)
  forwarded.headers.set("X-Forwarded-Host", url.host)
  return new Request(forwarded, { redirect: "manual" })
}

/**
 * Sends someone opening the admin to the origin's own, where `ADMIN_AT_ORIGIN` says it lives.
 * Payload accepts a session's writes only from its `SERVER_URL`, so an admin opened on another
 * hostname signs in and then refuses every save. Null for anything else, and when the origin
 * is the hostname they're already on. The sign-in page stays: a session is for one hostname,
 * and the Worker's admin bar and draft preview can only be tried with one of its own.
 */
export function adminRedirect(request: Request, env: WorkerEnv): Response | null {
  if (env.ADMIN_AT_ORIGIN !== "true" || !env.ORIGIN_URL) return null
  if (request.method !== "GET" && request.method !== "HEAD") return null
  const url = new URL(request.url)
  if (url.pathname !== "/admin" && !url.pathname.startsWith("/admin/")) return null
  if (url.pathname === "/admin/login") return null
  const target = new URL(url.pathname + url.search, env.ORIGIN_URL)
  if (target.host === url.host) return null
  return new Response(null, {
    status: 307,
    headers: { Location: target.href, "Cache-Control": "no-store" },
  })
}

/** Next's default `images.minimumCacheTTL`, which its image optimizer on Coolify sends. */
const IMAGE_MAX_AGE = 14400

/**
 * A resized image with the caching Next's optimizer gives it. OpenNext's image handler sets
 * Cache-Control only on images it can call immutable, and media from Payload never is, so
 * the rest went out without one and every view resized the image again.
 */
export function withImageCaching(pathname: string, response: Response): Response {
  if (pathname !== "/_next/image" || !response.ok || response.headers.has("Cache-Control")) {
    return response
  }
  const cached = new Response(response.body, response)
  cached.headers.set("Cache-Control", `public, max-age=${IMAGE_MAX_AGE}, must-revalidate`)
  return cached
}

export function withOrigin<Env extends WorkerEnv>(handler: WorkerHandler<Env>): WorkerHandler<Env> {
  return {
    async fetch(request, env, ctx) {
      // Payload reads it when its config first loads, on the isolate's first request.
      if (env.HYPERDRIVE) process.env.DATABASE_URI = env.HYPERDRIVE.connectionString

      const url = new URL(request.url)
      const { pathname } = url
      const origin = env.ORIGIN_URL
      if (!origin) return withImageCaching(pathname, await handler.fetch(request, env, ctx))

      const redirect = adminRedirect(request, env)
      if (redirect) return redirect
      if (isOriginPath(url)) return fetch(toOrigin(request, origin))

      const assets = env.ASSETS
      const response = await handler.fetch(
        request,
        {
          ...env,
          ASSETS: {
            // OpenNext's image handler passes a URL, not a Request.
            fetch: (input: Request | URL | string) => {
              const assetRequest = input instanceof Request ? input : new Request(input)
              return isOriginPath(new URL(assetRequest.url))
                ? fetch(toOrigin(assetRequest, origin))
                : assets.fetch(input)
            },
          },
        },
        ctx,
      )
      return withImageCaching(pathname, response)
    },
  }
}

/**
 * An error with what caused it, for the Worker's logs. Workers logs print only an error's
 * message and stack, so Drizzle's "Failed query" would arrive without the database error
 * that caused it.
 */
export function withCauses(value: unknown): unknown {
  if (!(value instanceof Error) || value.cause === undefined) return value
  const lines = [value.stack ?? String(value)]
  let cause: unknown = value.cause
  for (let depth = 0; cause !== undefined && depth < 5; depth++) {
    lines.push(
      `Caused by: ${cause instanceof Error ? (cause.stack ?? String(cause)) : String(cause)}`,
    )
    cause = cause instanceof Error ? cause.cause : undefined
  }
  return lines.join("\n")
}

/** Makes `console.error` and `console.warn` print each error's causes too. */
export function logErrorCauses(target: Pick<Console, "error" | "warn"> = console): void {
  for (const level of ["error", "warn"] as const) {
    const log = target[level].bind(target)
    target[level] = (...args: unknown[]) => log(...args.map(withCauses))
  }
}
