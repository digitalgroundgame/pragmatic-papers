/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- typed with JSDoc */
import { execSync } from "node:child_process"
import { blue, green, red } from "./ansi.mjs"
import { isMain } from "./is-main.ts"
import { startTestDatabase } from "./test-db.mjs"

/**
 * Where uploads can be kept. The S3 plugin adds fields to the upload collections, and only
 * when it's on, so a column can be missing from production's database alone. The plugin
 * connects to nothing here: the bucket's name only has to be set.
 */
const STORAGES = [
  { name: "on disk", env: { USE_LOCAL_STORAGE: "true" } },
  {
    name: "in S3",
    env: {
      USE_LOCAL_STORAGE: "false",
      S3_BUCKET: "unused",
      S3_REGION: "us-east-1",
      S3_ENDPOINT: "http://127.0.0.1:1",
      S3_ACCESS_KEY_ID: "unused",
      S3_SECRET_ACCESS_KEY: "unused",
    },
  },
]

/**
 * Asks Payload to create a migration, answering "no", and returns what it printed.
 * @param {Record<string, string | undefined>} env
 * @returns {string}
 */
const createMigration = (env) =>
  execSync('echo "n" | pnpm payload migrate:create', { env, encoding: "utf-8" })

/**
 * The storages whose schema has a change no migration makes, with the test database `env`
 * names already migrated.
 * @param {Record<string, string | undefined>} env
 * @param {(env: Record<string, string | undefined>) => string} [create]
 * @returns {string[]}
 */
export function pendingStorages(env, create = createMigration) {
  return STORAGES.filter((storage) => {
    console.warn(`${blue("●")} Checking for pending schema changes with uploads ${storage.name}...`)
    const output = create({ ...env, ...storage.env })
    if (output.includes("No schema changes detected")) {
      console.warn(`${green("✔")} No pending migrations with uploads ${storage.name}.`)
      return false
    }
    console.error(
      `${red("✖")} Pending migrations with uploads ${storage.name}! Please run 'pnpm payload migrate:create' locally and commit the result. If only S3 has them, declare the plugin's field on the collection first, as Media does with _objectKey.`,
    )
    console.warn(output)
    return true
  }).map((storage) => storage.name)
}

async function main() {
  process.env.PAYLOAD_SECRET ||= "test-secret"
  process.env.USE_LOCAL_STORAGE ||= "true"

  let database = null

  try {
    console.warn(`${blue("●")} Starting a test database for the migration check...`)
    // No snapshot: replaying every migration from scratch is what this checks.
    database = await startTestDatabase({
      migrate: (uri) => {
        console.warn(`${blue("●")} Running existing migrations...`)
        execSync("pnpm payload migrate", {
          env: { ...process.env, DATABASE_URI: uri },
          stdio: "inherit",
        })
      },
    })

    const pending = pendingStorages({ ...process.env, DATABASE_URI: database.uri })
    process.exitCode = pending.length > 0 ? 1 : 0
  } catch (error) {
    console.error(`${red("✖")} Error during migration check: ${error.message}`)
    if (error.stdout) console.warn(error.stdout)
    if (error.stderr) console.error(error.stderr)
    process.exitCode = 1
  } finally {
    if (database) {
      console.warn(`${blue("●")} Stopping the test database...`)
      database.stop()
    }
  }
}

if (isMain(import.meta.url)) await main()
