import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const WORKFLOW = path.resolve(import.meta.dirname, "../../.github/workflows/labels.yml")

// The inputs crazy-max/ghaction-github-labeler@v7 declares in its action.yml. An action
// ignores a `with:` key it doesn't declare, so a misspelt `dry-run` would let a PR's run
// change the repository's labels.
const LABELER_INPUTS = ["defaults", "files", "skip-delete", "dry-run", "exclude", "github-token"]

interface Step {
  uses?: string
  with?: Record<string, unknown>
}

const workflow = parse(readFileSync(WORKFLOW, "utf8")) as {
  jobs: Record<string, { steps: Step[] } | undefined>
}
const labeler = workflow.jobs.labeler?.steps.find((step) =>
  step.uses?.startsWith("crazy-max/ghaction-github-labeler@"),
)

describe("labels workflow", () => {
  it("uses labeler v7", () => {
    expect(labeler?.uses).toBe("crazy-max/ghaction-github-labeler@v7")
  })

  it("passes only inputs the labeler declares", () => {
    for (const key of Object.keys(labeler?.with ?? {})) {
      expect(LABELER_INPUTS, `unknown input ${key}`).toContain(key)
    }
  })

  it("dry-runs on pull requests and reads labels.yml", () => {
    expect(labeler?.with).toMatchObject({
      files: ".github/labels.yml",
      "dry-run": "${{ github.event_name == 'pull_request' }}",
      "skip-delete": false,
    })
  })
})
