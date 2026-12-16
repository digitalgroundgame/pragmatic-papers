import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

interface Step {
  name?: string
  run?: string
  env?: Record<string, unknown>
  with?: Record<string, string>
}

interface Job {
  name: string
  needs?: string | string[]
  if?: string
  strategy?: { "fail-fast"?: boolean; matrix: { shard: number[] } }
  steps: Step[]
}

const workflow = parse(
  readFileSync(resolve(import.meta.dirname, "../../.github/workflows/ci.yml"), "utf-8"),
) as { jobs: Record<string, Job> }

const step = (job: Job, name: string): Step => {
  const found = job.steps.find((s) => s.name === name)
  if (!found) throw new Error(`No step "${name}" in ${job.name}`)
  return found
}

describe("ci.yml's unit test shards", () => {
  const shards = workflow.jobs["unit-shards"]!
  const total = shards.strategy!.matrix.shard.length

  it("numbers the shards from 1, and one failing doesn't cancel the others", () => {
    expect(shards.strategy!.matrix.shard).toEqual(Array.from({ length: total }, (_, i) => i + 1))
    expect(shards.strategy!["fail-fast"]).toBe(false)
  })

  it("runs each shard as its share of the same total, under a name that says so", () => {
    expect(shards.name).toBe(`Unit tests (\${{ matrix.shard }}/${total})`)
    expect(step(shards, "Run unit and script tests").run).toContain(
      `--shard=\${{ matrix.shard }}/${total}`,
    )
  })

  it("saves the pnpm store from one shard only", () => {
    expect(step(shards, "Set up Node.js environment").with!["save-pnpm-cache"]).toBe(
      "${{ matrix.shard == 1 && 'true' || 'false' }}",
    )
  })

  it("uploads each shard's coverage under its own name", () => {
    expect(step(shards, "Upload coverage for the report").with!.name).toBe(
      "coverage-final-unit-${{ matrix.shard }}",
    )
  })

  it("keeps one job named for the required check, which passes when the shards pass or skip", () => {
    const check = workflow.jobs["unit-tests"]!
    expect(check.name).toBe("Unit tests")
    expect(check.needs).toBe("unit-shards")
    // Without it, a failed shard would skip this job, and a skipped required check passes.
    expect(check.if).toBe("${{ !cancelled() }}")
    expect(check.steps[0]!.run).toContain('[ "$RESULT" = success ] || [ "$RESULT" = skipped ]')
  })

  it("has the Coverage job run only when every shard passed, and merge them all", () => {
    const coverage = workflow.jobs.coverage!
    // The shards, not the check above: that one passes when they were skipped.
    expect(coverage.needs).toContain("unit-shards")
    expect(coverage.if).toContain("needs.unit-shards.result == 'success'")
    expect(step(coverage, "Download unit coverage").with!.pattern).toBe("coverage-final-unit-*")
    const merge = step(coverage, "Merge coverage")
    expect(merge.env!.UNIT_SHARDS).toBe(total)
    expect(merge.run).toContain('"${#UNIT[@]}" -ne "$UNIT_SHARDS"')
    expect(merge.run).toContain('PARTS+=("--unit=$shard")')
  })
})
