import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

interface Step {
  name?: string
  uses?: string
  run?: string
  with?: { script?: string }
}

const workflow = parse(
  readFileSync(resolve(import.meta.dirname, "../../.github/workflows/ci.yml"), "utf-8"),
) as { jobs: Record<string, { steps: Step[] }> }
const steps = workflow.jobs.coverage!.steps

// Which packages the two scripts may import is checked by workflow-scripts.test.ts.
describe("ci.yml's Coverage job", () => {
  it("installs nothing", () => {
    expect(steps.map((step) => step.uses)).not.toContain("./.github/actions/setup-project")
    expect(steps.filter((step) => /\b(pnpm|npm|npx|tsx)\b/.test(step.run ?? ""))).toEqual([])
  })

  it("merges with plain Node 24", () => {
    const node = steps.findIndex((step) => step.uses?.startsWith("actions/setup-node@"))
    const merge = steps.findIndex((step) => step.name === "Merge coverage")
    expect(node).toBeGreaterThan(-1)
    expect(node).toBeLessThan(merge)
    expect(steps[merge]!.run).toContain("node scripts/merge-coverage.ts coverage")
  })

  it("posts the report through github-script, with its Octokit", () => {
    const report = steps.find((step) => step.name === "Post coverage report")!
    expect(report.uses).toMatch(/^actions\/github-script@/)
    expect(report.with!.script).toContain("/scripts/coverage-report.ts`)")
    expect(report.with!.script).toContain("await run({ github })")
  })
})
