import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { startLocalPostgres } from "../../scripts/local-postgres.ts"
import {
  type Deps,
  LEFT_TO_CI,
  main,
  needsInstall,
  parseArgs,
  runChecks,
  STEPS,
  summary,
  UsageError,
} from "../../scripts/check.ts"

const ROOT = resolve(__dirname, "../..")

/** Deps that record every command, fail the ones `failing` matches, and tick a second a call. */
function fake({ failing = [] as string[], installed = true } = {}) {
  const commands: string[] = []
  const envs: Record<string, string>[] = []
  const lines: string[] = []
  let clock = 0
  const deps: Deps = {
    run: (command, args, env = {}) => {
      const line = [command, ...args].join(" ")
      commands.push(line)
      envs.push(env)
      return !failing.some((part) => line.includes(part))
    },
    mtime: (path) => (path.endsWith("pnpm-lock.yaml") ? 1 : installed ? 2 : undefined),
    log: (line) => lines.push(line),
    now: () => (clock += 1000),
  }
  return { deps, commands, envs, output: () => lines.join("\n") }
}

describe("parseArgs()", () => {
  it("runs every step, and installs when needed, by default", () => {
    expect(parseArgs([])).toEqual({ steps: [...STEPS], install: true, help: false })
  })

  it("keeps the steps in their own order, whatever order --only names them in", () => {
    expect(parseArgs(["--only", "build,format"]).steps).toEqual(["format", "build"])
    expect(parseArgs(["--only=lint"]).steps).toEqual(["lint"])
  })

  it("leaves out skipped steps", () => {
    expect(parseArgs(["--skip", "build,unit"]).steps).toEqual([
      "format",
      "lint",
      "types",
      "migrations",
    ])
    expect(parseArgs(["--only", "lint,types", "--skip=types"]).steps).toEqual(["lint"])
  })

  it("reads --no-install and --help", () => {
    expect(parseArgs(["--no-install"]).install).toBe(false)
    expect(parseArgs(["-h"]).help).toBe(true)
    expect(parseArgs(["--help"]).help).toBe(true)
  })

  it.each([
    [["--only", "nope"], "Unknown step: nope"],
    [["--skip", "lint,e2e"], "Unknown step: e2e"],
    [["--only"], "--only needs a list of steps"],
    [["--only", "--skip", "lint"], "--only needs a list of steps"],
    [["--fast"], "Unknown argument: --fast"],
    [["lint"], "Unknown argument: lint"],
    [["--only", "lint", "--skip", "lint"], "Nothing to run"],
  ])("refuses %j", (argv, message) => {
    expect(() => parseArgs(argv)).toThrow(UsageError)
    expect(() => parseArgs(argv)).toThrow(message)
  })
})

describe("needsInstall()", () => {
  const mtime = (files: Record<string, number>) => (path: string) =>
    files[path.replace(/^\.?\//, "")]

  it("installs when node_modules is missing", () => {
    expect(needsInstall(mtime({ "pnpm-lock.yaml": 1 }))).toBe(true)
  })

  it("installs when the lockfile changed since the last install", () => {
    expect(needsInstall(mtime({ "pnpm-lock.yaml": 3, "node_modules/.modules.yaml": 2 }))).toBe(true)
  })

  it("skips an install that's up to date", () => {
    expect(needsInstall(mtime({ "pnpm-lock.yaml": 1, "node_modules/.modules.yaml": 2 }))).toBe(
      false,
    )
  })
})

describe("runChecks()", () => {
  it("runs the scripts CI runs, in order", () => {
    const { deps, commands } = fake()
    runChecks({ steps: [...STEPS], install: true }, deps)
    expect(commands).toEqual([
      "pnpm format",
      "pnpm lint:ci",
      "pnpm exec next typegen",
      "pnpm check-types",
      "pnpm migrate:index --check",
      "node scripts/local-postgres.ts",
      "node scripts/check-pending-migrations.mjs",
      "pnpm test:unit:coverage --coverage.enabled=false",
      "node scripts/check-build.ts",
    ])
  })

  it("runs every script CI's Static checks job runs with node", () => {
    const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8")
    const job = ci.slice(ci.indexOf("name: Static checks"), ci.indexOf("name: Unit tests"))
    const scripts = [...job.matchAll(/run: (node scripts\/\S+)/g)].map((match) => match[1])
    const { deps, commands } = fake()
    runChecks({ steps: [...STEPS], install: true }, deps)
    expect(scripts).toContain("node scripts/check-pending-migrations.mjs")
    for (const script of scripts) expect(commands).toContain(script)
  })

  it("has CI check formatting on every PR, Markdown-only ones included", () => {
    const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8")
    const filter = ci.slice(ci.indexOf("            static:"), ci.indexOf("            unit:"))
    expect(filter).toContain('- "**"')
    expect(filter).not.toMatch(/- "!/)
  })

  it("has lint-staged format every kind of file the format check reads", () => {
    const globs = Object.entries(
      JSON.parse(readFileSync(join(ROOT, ".lintstagedrc.json"), "utf8")) as Record<
        string,
        string[]
      >,
    )
      .filter(([, commands]) => commands.some((command) => command.includes("prettier --write")))
      .flatMap(([glob]) => /\{(.+)\}/.exec(glob)![1]!.split(","))
    const checked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter((file) => /\.(?:[cm]?[jt]sx?|jsonc?|s?css|mdx?|ya?ml)$/.test(file))
      .map((file) => file.slice(file.lastIndexOf(".") + 1))
    for (const extension of new Set(checked)) expect(globs, extension).toContain(extension)
  })

  it("names only scripts package.json has", () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
      scripts: Record<string, string>
    }
    const { deps, commands } = fake()
    runChecks({ steps: [...STEPS], install: true }, deps)
    for (const command of commands) {
      const [bin, script] = command.split(" ")
      if (bin === "pnpm" && script !== "exec") expect(scripts, command).toHaveProperty(script!)
    }
    expect(scripts.check).toBe("node scripts/check.ts")
  })

  it("keeps going after a failure", () => {
    const { deps, commands } = fake({ failing: ["lint:ci", "check-build"] })
    const results = runChecks({ steps: [...STEPS], install: true }, deps)
    expect(commands).toHaveLength(9)
    expect(results.filter((result) => !result.ok).map((result) => result.step)).toEqual([
      "lint",
      "build",
    ])
  })

  it("skips tsc when route types can't be generated, and fails the step", () => {
    const { deps, commands } = fake({ failing: ["typegen"] })
    const results = runChecks({ steps: ["types", "unit"], install: true }, deps)
    expect(commands).not.toContain("pnpm check-types")
    expect(results).toEqual([
      { step: "types", ok: false, seconds: 1 },
      { step: "unit", ok: true, seconds: 1 },
    ])
  })

  it("lets next build skip its type check only when the types step runs", () => {
    const withTypes = fake()
    runChecks({ steps: ["types", "build"], install: true }, withTypes.deps)
    expect(withTypes.envs.at(-1)).toEqual({ SKIP_BUILD_TYPE_CHECK: "true" })

    const alone = fake()
    runChecks({ steps: ["build"], install: true }, alone.deps)
    expect(alone.envs.at(-1)).toEqual({})
  })

  it("installs first on a fresh clone", () => {
    const { deps, commands } = fake({ installed: false })
    runChecks({ steps: ["format"], install: true }, deps)
    expect(commands).toEqual(["pnpm install --frozen-lockfile", "pnpm format"])
  })

  it("doesn't install when told not to", () => {
    const { deps, commands } = fake({ installed: false })
    runChecks({ steps: ["format"], install: false }, deps)
    expect(commands).toEqual(["pnpm format"])
  })

  it("stops when the install fails, since nothing else can run", () => {
    const { deps, commands } = fake({ installed: false, failing: ["install"] })
    const results = runChecks({ steps: [...STEPS], install: true }, deps)
    expect(commands).toEqual(["pnpm install --frozen-lockfile"])
    expect(results).toEqual([{ step: "install", ok: false, seconds: 1 }])
  })
})

describe("summary()", () => {
  it("lists what passed, failed and was skipped, and how to rerun the failures", () => {
    const text = summary(
      [
        { step: "format", ok: true, seconds: 12 },
        { step: "lint", ok: false, seconds: 40 },
        { step: "types", ok: false, seconds: 3 },
      ],
      ["format", "lint", "types"],
    )
    expect(text).toContain("✔ format     12s")
    expect(text).toContain("✖ lint       40s")
    expect(text).toContain("– build      skipped")
    expect(text).toContain("Failed: lint, types. Rerun with: pnpm check --only lint,types")
    expect(text).not.toContain("All checks passed")
  })

  it("says what CI still runs", () => {
    const text = summary([{ step: "format", ok: true, seconds: 1 }], ["format"])
    expect(text).toContain("All checks passed.")
    for (const name of ["integration", "Storybook", "E2E", "Lighthouse"]) {
      expect(text).toContain(name)
    }
    expect(text).toContain(`Left to CI: ${LEFT_TO_CI.join(", ")}.`)
  })

  it("marks the steps a failed install kept from running", () => {
    const text = summary([{ step: "install", ok: false, seconds: 5 }], [...STEPS])
    expect(text).toContain("✖ install    5s")
    expect(text).toContain("– format     not run")
    expect(text).toMatch(/Failed: install\.$/)
  })
})

describe("main()", () => {
  it("exits 0 when everything passes", () => {
    const { deps, output } = fake()
    expect(main([], deps)).toBe(0)
    expect(output()).toContain("All checks passed.")
  })

  it("exits 1 when a check fails, after running the rest", () => {
    const { deps, commands, output } = fake({ failing: ["pnpm format"] })
    expect(main(["--skip", "build"], deps)).toBe(1)
    expect(commands.at(-1)).toBe("pnpm test:unit:coverage --coverage.enabled=false")
    expect(output()).toContain("Failed: format.")
  })

  it("exits 2 with the usage, and runs nothing, on a bad argument", () => {
    const { deps, commands, output } = fake()
    expect(main(["--only", "nope"], deps)).toBe(2)
    expect(commands).toEqual([])
    expect(output()).toContain("Unknown step: nope")
    expect(output()).toContain("Usage: pnpm check")
  })

  it("prints the usage for --help and runs nothing", () => {
    const { deps, commands, output } = fake()
    expect(main(["--help"], deps)).toBe(0)
    expect(commands).toEqual([])
    expect(output()).toContain("Usage: pnpm check")
  })

  it("lets an error that isn't misuse through", () => {
    const { deps } = fake()
    deps.log = () => {
      throw new Error("disk full")
    }
    expect(() => main([], deps)).toThrow("disk full")
  })
})

describe("startLocalPostgres()", () => {
  const LOCAL = "postgres://postgres:postgres@127.0.0.1:5432/pp_test"

  /** An exec that knows the listed commands and throws for any other, recording all calls. */
  function exec(known: Record<string, string>) {
    const calls: string[] = []
    const run = (command: string, args: string[]) => {
      calls.push([command, ...args].join(" "))
      if (!(command in known)) throw new Error(`${command} failed`)
      return known[command]!
    }
    return { run, calls }
  }

  it("starts the cluster on the database's port when it's down", () => {
    const { run, calls } = exec({
      pg_lsclusters: "16 main 5432 down postgres /var/lib/postgresql/16/main log\n",
      pg_ctlcluster: "",
    })
    expect(startLocalPostgres(LOCAL, run)).toEqual(["16/main"])
    expect(calls).toEqual([
      "pg_isready -h 127.0.0.1 -p 5432",
      "pg_lsclusters --no-header",
      "pg_ctlcluster 16 main start",
    ])
  })

  it("leaves a database that answers alone", () => {
    const { run, calls } = exec({ pg_isready: "accepting connections" })
    expect(startLocalPostgres(LOCAL, run)).toEqual([])
    expect(calls).toEqual(["pg_isready -h 127.0.0.1 -p 5432"])
  })

  it("leaves clusters on other ports, and ones already online, alone", () => {
    const { run, calls } = exec({
      pg_lsclusters: "15 old 5433 down postgres /a log\n16 main 5432 online postgres /b log\n",
      pg_ctlcluster: "",
    })
    expect(startLocalPostgres(LOCAL, run)).toEqual([])
    expect(calls).not.toContain("pg_ctlcluster 15 old start")
  })

  it("assumes port 5432 when the address names none", () => {
    const { run } = exec({ pg_lsclusters: "16 main 5432 down\n", pg_ctlcluster: "" })
    expect(startLocalPostgres("postgres://localhost/pp_test", run)).toEqual(["16/main"])
  })

  it("does nothing without Debian's cluster tools", () => {
    const { run } = exec({})
    expect(startLocalPostgres(LOCAL, run)).toEqual([])
  })

  it.each([
    ["no TEST_DATABASE_URI", undefined],
    ["a remote database", "postgres://postgres:postgres@db.example.com:5432/pp_test"],
    ["a malformed address", "not a uri"],
  ])("runs nothing for %s", (_, uri) => {
    const { run, calls } = exec({})
    expect(startLocalPostgres(uri, run)).toEqual([])
    expect(calls).toEqual([])
  })
})
