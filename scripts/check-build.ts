// The build step of `pnpm check`: `next build` against a migrated throwaway database, the
// one tests use (scripts/test-db.mjs: TEST_DATABASE_URI, or a Postgres container).

import { execSync } from "node:child_process"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { blue, green, red } from "./ansi.mjs"
import { startLocalPostgresHere } from "./local-postgres.ts"
import { startTestDatabase } from "./test-db.mjs"

/* v8 ignore start -- the real build, exercised by running `pnpm check` */
async function main() {
  process.env.PAYLOAD_SECRET ||= "check-only"
  process.env.USE_LOCAL_STORAGE ||= "true"
  process.env.SERVER_URL ||= "http://localhost:8000"

  startLocalPostgresHere()

  let database = null
  try {
    console.warn(`${blue("●")} Starting a database for the build...`)
    database = await startTestDatabase({
      snapshot: true,
      migrate: (uri) => {
        console.warn(`${blue("●")} Running database migrations...`)
        execSync("pnpm payload migrate", {
          env: { ...process.env, DATABASE_URI: uri },
          stdio: "inherit",
        })
      },
    })
    execSync("pnpm build", {
      env: { ...process.env, DATABASE_URI: database.uri },
      stdio: "inherit",
    })
    console.warn(`${green("✔")} Built.`)
  } catch (error) {
    console.error(`${red("✖")} Build failed: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
  } finally {
    database?.stop()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main()
}
/* v8 ignore stop */
