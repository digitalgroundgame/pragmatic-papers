// Starts this machine's Postgres for the checks that need the test database
// (TEST_DATABASE_URI, scripts/test-db.mjs), when a cloud session's cluster is down.

import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])

/** Runs a command and answers its output; throws when it fails or isn't installed. */
export type Exec = (command: string, args: string[]) => string

/**
 * Starts this machine's Postgres when TEST_DATABASE_URI names it and it's down, as a cloud
 * session's can be. Answers the clusters it started. Does nothing for a remote database, a
 * database that answers, or a machine without Debian's cluster tools.
 */
export function startLocalPostgres(uri: string | undefined, exec: Exec): string[] {
  if (!uri) return []
  let url: URL
  try {
    url = new URL(uri)
  } catch {
    return []
  }
  if (!LOCAL_HOSTS.has(url.hostname)) return []
  const port = url.port || "5432"
  try {
    exec("pg_isready", ["-h", url.hostname, "-p", port])
    return []
  } catch {
    // Not answering, or no pg_isready: look for a cluster to start.
  }
  let clusters: string
  try {
    clusters = exec("pg_lsclusters", ["--no-header"])
  } catch {
    return []
  }
  const started: string[] = []
  for (const line of clusters.split("\n")) {
    const [version, name, clusterPort, status] = line.trim().split(/\s+/)
    if (!version || !name || clusterPort !== port || status !== "down") continue
    exec("pg_ctlcluster", [version, name, "start"])
    started.push(`${version}/${name}`)
  }
  return started
}

/* v8 ignore start -- the real machine, exercised by running `pnpm check` */
export function startLocalPostgresHere(): void {
  const exec: Exec = (command, args) =>
    execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  for (const cluster of startLocalPostgres(process.env.TEST_DATABASE_URI, exec)) {
    console.warn(`Started Postgres cluster ${cluster}.`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startLocalPostgresHere()
}
/* v8 ignore stop */
