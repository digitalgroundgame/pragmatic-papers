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

describe("ci.yml's integration test shards", () => {
  const shards = workflow.jobs["integration-shards"]!
  const total = shards.strategy!.matrix.shard.length

  it("numbers the shards from 1, and one failing doesn't cancel the others", () => {
    expect(shards.strategy!.matrix.shard).toEqual(Array.from({ length: total }, (_, i) => i + 1))
    expect(shards.strategy!["fail-fast"]).toBe(false)
  })

  it("runs each shard as its share of the same total, under a name that says so", () => {
    expect(shards.name).toBe(`Integration tests (\${{ matrix.shard }}/${total})`)
    expect(step(shards, "Run integration tests").run).toContain(
      `--shard=\${{ matrix.shard }}/${total}`,
    )
  })

  it("uploads each shard's coverage under its own name", () => {
    expect(step(shards, "Upload coverage for the report").with!.name).toBe(
      "coverage-final-integration-${{ matrix.shard }}",
    )
  })

  it("keeps one job named for the required check, which passes when the shards pass or skip", () => {
    const check = workflow.jobs["integration-tests"]!
    expect(check.name).toBe("Integration tests")
    expect(check.needs).toBe("integration-shards")
    // Without it, a failed shard would skip this job, and a skipped required check passes.
    expect(check.if).toBe("${{ !cancelled() }}")
    expect(check.steps[0]!.run).toContain('[ "$RESULT" = success ] || [ "$RESULT" = skipped ]')
  })

  it("has the Coverage job wait for every shard and count them all or none", () => {
    const coverage = workflow.jobs.coverage!
    expect(coverage.needs).toContain("integration-tests")
    expect(step(coverage, "Download integration coverage").with!.pattern).toBe(
      "coverage-final-integration-*",
    )
    expect(step(coverage, "Download the merge queue's integration coverage").run).toContain(
      "--pattern 'coverage-final-integration-*'",
    )
    const merge = step(coverage, "Merge coverage")
    expect(merge.env!.INTEGRATION_SHARDS).toBe(total)
    expect(merge.run).toContain('"${#INTEGRATION[@]}" -eq "$INTEGRATION_SHARDS"')
  })
})
