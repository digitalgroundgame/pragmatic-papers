/**
 * Throws away the pages a Worker's build prerendered from its empty database, once the
 * Worker is deployed. Run by .github/workflows/worker.yml after `wrangler deploy`:
 *
 *   node scripts/revalidate-worker.ts
 *
 * Cloudflare can still answer with the version before for a few seconds after a deploy, and
 * `/next/revalidate-all` only clears the build that answers it. A page without a
 * `revalidate` time (/account, the feeds) would then keep the build's empty copy, so this
 * asks again until the build in `.next/BUILD_ID` answers, and fails if it never does.
 *
 * Reads SERVER_URL (the Worker's URL) and SITE_PAYLOAD_SECRET.
 */
import { readFileSync } from "node:fs"

import { isMain } from "./is-main.ts"

export interface Config {
  url: string
  secret: string
  build: string
}

export interface Deps {
  fetch: typeof fetch
  sleep: (ms: number) => Promise<void>
  log: (message: string) => void
}

export const ATTEMPTS = 40
export const WAIT_MS = 3_000
const TIMEOUT_MS = 30_000

export function readConfig(env: Record<string, string | undefined>, buildId: string): Config {
  const read = (name: string) => {
    const value = env[name]
    if (!value) throw new Error(`${name} is not set`)
    return value
  }
  const build = buildId.trim()
  if (!build) throw new Error(".next/BUILD_ID is empty")
  return { url: read("SERVER_URL"), secret: read("SITE_PAYLOAD_SECRET"), build }
}

/** Asks once. Null when the deployed build answered, or else what happened instead. */
async function revalidate({ url, secret, build }: Config, deps: Deps): Promise<string | null> {
  try {
    const response = await deps.fetch(`${url}/next/revalidate-all`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return `answered ${response.status}`
    const answer = (await response.json()) as { build?: string | null }
    return answer.build === build ? null : `build ${answer.build ?? "unknown"} answered`
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export async function main(config: Config, deps: Deps): Promise<void> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const problem = await revalidate(config, deps)
    if (problem === null) {
      deps.log(`Build ${config.build} threw its prerendered pages away`)
      return
    }
    deps.log(`Waiting for build ${config.build}: ${problem}`)
    if (attempt < ATTEMPTS) await deps.sleep(WAIT_MS)
  }
  throw new Error(
    `Build ${config.build} never answered /next/revalidate-all, so readers may get pages built from an empty database`,
  )
}

if (isMain(import.meta.url)) {
  await main(readConfig(process.env, readFileSync(".next/BUILD_ID", "utf8")), {
    fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (message) => process.stdout.write(`${message}\n`),
  })
}
