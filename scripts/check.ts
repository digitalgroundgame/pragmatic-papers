// `pnpm check`: every check a PR must pass that fits on one machine, for a person, a cloud
// session and CI's jobs alike. Each step runs the pnpm script CI runs, keeps going after a
// failure, and the run ends with what failed.
//
// Imports nothing from node_modules at load, so it can run `pnpm install` on a fresh clone.

import { spawnSync } from "node:child_process"
import { existsSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

export const STEPS = ["format", "lint", "types", "migrations", "unit", "build"] as const
export type Step = (typeof STEPS)[number]

/** Too slow, or in need of more than one machine has: CI runs these on the PR. */
export const LEFT_TO_CI = [
  "integration tests (pnpm test:integration)",
  "Storybook (pnpm test:storybook)",
  "E2E (pnpm test:e2e)",
  "Lighthouse (pnpm lighthouse)",
]

export const USAGE = `Usage: pnpm check [--only <steps>] [--skip <steps>] [--no-install]

Runs ${STEPS.join(", ")}, in that order, and lists what failed.

  --only <steps>   run only these steps (comma-separated)
  --skip <steps>   leave these steps out
  --no-install     don't run pnpm install, even when node_modules is missing or stale
  --help           show this`

export class UsageError extends Error {}

export interface Options {
  steps: Step[]
  install: boolean
  help: boolean
}

function stepList(flag: string, value: string | undefined): Step[] {
  if (!value || value.startsWith("--")) throw new UsageError(`${flag} needs a list of steps.`)
  const names = value.split(",").filter(Boolean)
  const unknown = names.filter((name) => !STEPS.includes(name as Step))
  if (unknown.length > 0) {
    throw new UsageError(`Unknown step: ${unknown.join(", ")}. Steps: ${STEPS.join(", ")}.`)
  }
  return names as Step[]
}

export function parseArgs(argv: string[]): Options {
  let only: Step[] | undefined
  let skip: Step[] = []
  let install = true
  let help = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    const [flag, inline] = arg.split(/=(.*)/s) as [string, string | undefined]
    if (flag === "--only") only = stepList(flag, inline ?? argv[++i])
    else if (flag === "--skip") skip = stepList(flag, inline ?? argv[++i])
    else if (arg === "--no-install") install = false
    else if (arg === "--help" || arg === "-h") help = true
    else throw new UsageError(`Unknown argument: ${arg}`)
  }
  const steps = STEPS.filter((step) => (only ? only.includes(step) : true) && !skip.includes(step))
  if (steps.length === 0 && !help) throw new UsageError("Nothing to run.")
  return { steps, install, help }
}

/** Runs a command with this process's output, and answers whether it succeeded. */
export type Run = (command: string, args: string[], env?: Record<string, string>) => boolean

export interface Deps {
  run: Run
  /** A file's modification time in ms, or undefined when it doesn't exist. */
  mtime: (path: string) => number | undefined
  log: (line: string) => void
  now: () => number
}

/** Whether node_modules is missing, or older than the lockfile. */
export function needsInstall(mtime: Deps["mtime"], root = "."): boolean {
  const installed = mtime(join(root, "node_modules/.modules.yaml"))
  const lockfile = mtime(join(root, "pnpm-lock.yaml"))
  return installed === undefined || (lockfile !== undefined && lockfile > installed)
}

const COMMANDS: Record<Step, (ran: Step[]) => Parameters<Run>[]> = {
  format: () => [["pnpm", ["format"]]],
  lint: () => [["pnpm", ["lint:ci"]]],
  // Route types first, as CI does: tsc reads the ones `next typegen` writes.
  types: () => [
    ["pnpm", ["exec", "next", "typegen"]],
    ["pnpm", ["check-types"]],
  ],
  // The index, then that the schema has no change without a migration (needs the test database).
  migrations: () => [
    ["pnpm", ["migrate:index", "--check"]],
    ["node", ["scripts/local-postgres.ts"]],
    ["node", ["scripts/check-pending-migrations.mjs"]],
  ],
  // CI's script, without the coverage report, as the merge queue runs it.
  unit: () => [["pnpm", ["test:unit:coverage", "--coverage.enabled=false"]]],
  // next build type-checks too; once is enough when the types step ran.
  build: (ran) => {
    const env: Record<string, string> = ran.includes("types")
      ? { SKIP_BUILD_TYPE_CHECK: "true" }
      : {}
    return [["node", ["scripts/check-build.ts"], env]]
  },
}

export interface Result {
  step: Step | "install"
  ok: boolean
  seconds: number
}

export function runChecks(options: Pick<Options, "steps" | "install">, deps: Deps): Result[] {
  const results: Result[] = []
  const timed = (step: Result["step"], commands: Parameters<Run>[]) => {
    deps.log(`\n── ${step} ──`)
    const start = deps.now()
    // A step's later commands depend on its earlier ones, so it stops at the first failure.
    const ok = commands.every((command) => deps.run(...command))
    results.push({ step, ok, seconds: Math.round((deps.now() - start) / 1000) })
    return ok
  }

  if (options.install && needsInstall(deps.mtime)) {
    // Nothing else can run without dependencies.
    if (!timed("install", [["pnpm", ["install", "--frozen-lockfile"]]])) return results
  }
  for (const step of options.steps) timed(step, COMMANDS[step](options.steps))
  return results
}

export function summary(results: Result[], steps: Step[]): string {
  const ran = new Map(results.map((result) => [result.step, result]))
  const names: Result["step"][] = [...(ran.has("install") ? (["install"] as const) : []), ...STEPS]
  const lines = names.map((name) => {
    const result = ran.get(name)
    if (result) return `  ${result.ok ? "✔" : "✖"} ${name.padEnd(10)} ${result.seconds}s`
    return `  – ${name.padEnd(10)} ${steps.includes(name as Step) ? "not run" : "skipped"}`
  })
  const failed = results.filter((result) => !result.ok).map((result) => result.step)
  const rerun = failed.filter((step) => step !== "install")
  return [
    "",
    "Checks:",
    ...lines,
    `Left to CI: ${LEFT_TO_CI.join(", ")}.`,
    failed.length === 0
      ? "All checks passed."
      : `Failed: ${failed.join(", ")}.` +
        (rerun.length > 0 ? ` Rerun with: pnpm check --only ${rerun.join(",")}` : ""),
  ].join("\n")
}

/** Runs the checks for `argv` and answers the exit code: 0, 1 for a failed check, 2 for misuse. */
export function main(argv: string[], deps: Deps): number {
  let options: Options
  try {
    options = parseArgs(argv)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    deps.log(`${error.message}\n\n${USAGE}`)
    return 2
  }
  if (options.help) {
    deps.log(USAGE)
    return 0
  }
  const results = runChecks(options, deps)
  deps.log(summary(results, options.steps))
  return results.every((result) => result.ok) ? 0 : 1
}

/* v8 ignore start -- the real process, exercised by running the command */
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2), {
    run: (command, args, env = {}) =>
      spawnSync(command, args, {
        stdio: "inherit",
        env: { ...process.env, ...env },
        // pnpm is pnpm.cmd on Windows, which only a shell can start.
        shell: process.platform === "win32",
      }).status === 0,
    mtime: (path) => (existsSync(path) ? statSync(path).mtimeMs : undefined),
    log: (line) => console.warn(line),
    now: Date.now,
  })
}
/* v8 ignore stop */
