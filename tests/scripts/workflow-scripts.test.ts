import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, normalize, relative, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const ROOT = resolve(__dirname, "../..")

/** The repo files `file` imports by relative path, and theirs. */
function localImports(file: string, seen = new Set<string>()): Set<string> {
  for (const [, spec] of readFileSync(join(ROOT, file), "utf8").matchAll(
    /^(?:import|export)\b[^"']*?from\s+["'](\.{1,2}\/[^"']+)["']/gm,
  )) {
    const target = normalize(relative(ROOT, resolve(ROOT, dirname(file), spec!)))
    if (seen.has(target)) continue
    seen.add(target)
    localImports(target, seen)
  }
  return seen
}

/**
 * The packages `file` imports at runtime: a type-only import is stripped by Node, and a
 * dynamic `import()` only runs where it's reached (the scripts' own command-line entry).
 */
function packageImports(file: string): string[] {
  return [
    ...readFileSync(join(ROOT, file), "utf8").matchAll(
      /^(?:import|export)\s+(?!type\b)[^"']*?from\s+["']([^"'.][^"']*)["']/gm,
    ),
  ]
    .map(([, spec]) => spec!)
    .filter((spec) => !spec.startsWith("node:"))
}

interface Step {
  uses?: string
  run?: string
  with?: { "sparse-checkout"?: string; script?: string }
}

interface Case {
  name: string
  script: string
  /** The sparse checkout's paths; undefined for a full checkout. */
  listed?: string[]
  githubScript: boolean
}

const workflows = readdirSync(join(ROOT, ".github/workflows")).filter((f) => f.endsWith(".yml"))
const cases: Case[] = workflows.flatMap((workflow) => {
  const { jobs } = parse(readFileSync(join(ROOT, ".github/workflows", workflow), "utf8")) as {
    jobs: Record<string, { steps?: Step[] }>
  }
  return Object.entries(jobs).flatMap(([job, { steps = [] }]) => {
    const checkouts = steps.filter((step) => step.uses?.startsWith("actions/checkout@"))
    const sparse = checkouts.length === 1 ? checkouts[0]!.with?.["sparse-checkout"] : undefined
    const listed = sparse?.split("\n").map((line) => line.trim())
    return steps.flatMap((step) => {
      const githubScript = step.uses?.startsWith("actions/github-script@") ?? false
      const source = githubScript ? (step.with?.script ?? "") : (step.run ?? "")
      const pattern = githubScript
        ? /\$\{process\.env\.GITHUB_WORKSPACE\}\/(scripts\/[\w-]+\.ts)/g
        : /\bnode (scripts\/[\w-]+\.(?:ts|mjs))/g
      return [...source.matchAll(pattern)].map(([, script]) => ({
        name: `${workflow} ${job}: ${script}`,
        script: script!,
        listed,
        githubScript,
      }))
    })
  })
})

describe("scripts the workflows run without installing", () => {
  it("finds the scripts it checks", () => {
    expect(cases.filter((c) => c.githubScript).map((c) => c.name)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("sentry-fix.yml"),
        expect.stringContaining("storybook-pr.ts"),
        expect.stringContaining("release-train.yml"),
      ]),
    )
  })

  // The Coverage job installs nothing either, and runs its merge with plain Node.
  it("ci.yml coverage: scripts/merge-coverage.ts imports no package", () => {
    const script = "scripts/merge-coverage.ts"
    expect(cases.map((c) => c.name)).toContain(`ci.yml coverage: ${script}`)
    for (const file of [script, ...localImports(script)])
      expect({ file, packages: packageImports(file) }).toEqual({ file, packages: [] })
  })

  it.each(cases.filter((c) => c.listed))(
    "$name: the sparse checkout lists every file the script imports",
    ({ script, listed }) => {
      const needed = [script, ...localImports(script)]
      // An entry names a file or, like `scripts`, a whole folder.
      const covered = (file: string) =>
        listed!.some((entry) => file === entry || file.startsWith(`${entry.replace(/\/$/, "")}/`))
      expect(needed.filter((file) => !covered(file))).toEqual([])
    },
  )

  // github-script runs the TypeScript on Node 24 with no node_modules: Octokit is the one
  // it hands over, so only types may come from a package.
  it.each(cases.filter((c) => c.githubScript))(
    "$name imports no package at runtime, and exports run",
    ({ script }) => {
      for (const file of [script, ...localImports(script)])
        expect({ file, packages: packageImports(file) }).toEqual({ file, packages: [] })
      expect(readFileSync(join(ROOT, script), "utf8")).toMatch(/^export const run = /m)
    },
  )
})

// A step that runs dev's copy of a script (`git show "$BASE_SHA:scripts/x.ts" >
// "$RUNNER_TEMP/x.ts"`) has that file alone, so it can't import another of ours: a PR's
// workflow may predate a file dev's copy would import.
const copied = workflows.flatMap((workflow) => {
  const { jobs } = parse(readFileSync(join(ROOT, ".github/workflows", workflow), "utf8")) as {
    jobs: Record<string, { steps?: Step[] }>
  }
  return Object.entries(jobs).flatMap(([job, { steps = [] }]) =>
    steps.flatMap(({ run = "" }) => {
      const files = [...run.matchAll(/git show "[^"]*:(scripts\/[\w-]+\.ts)"/g)].map(([, f]) => f!)
      return files.map((script) => ({ name: `${workflow} ${job}: ${script}`, script }))
    }),
  )
})

describe("scripts the workflows copy out of the base branch", () => {
  it("finds the scripts it checks", () => {
    expect(copied.map((c) => c.script)).toEqual(
      expect.arrayContaining(["scripts/review-effort.ts", "scripts/approval-policy.ts"]),
    )
  })

  it.each(copied)("$name imports none of our files", ({ script }) => {
    expect([...localImports(script)]).toEqual([])
  })
})
