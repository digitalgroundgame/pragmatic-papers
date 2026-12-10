import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const WORKFLOWS = path.resolve(import.meta.dirname, "../../.github/workflows")

interface Workflow {
  permissions?: unknown
  jobs: Record<string, { permissions?: unknown }>
}

const files = readdirSync(WORKFLOWS).filter((file) => file.endsWith(".yml"))

// A workflow that names no permissions gets the repository's default token, which can be
// read and write. Naming them, for the workflow or for each of its jobs, keeps a job to
// what it uses.
describe("workflow permissions", () => {
  it("finds the workflows", () => {
    expect(files.length).toBeGreaterThan(10)
  })

  it.each(files)("%s limits its token", (file) => {
    const workflow = parse(readFileSync(path.join(WORKFLOWS, file), "utf8")) as Workflow
    const unlimited =
      workflow.permissions === undefined
        ? Object.entries(workflow.jobs)
            .filter(([, job]) => job.permissions === undefined)
            .map(([name]) => name)
        : []
    expect(unlimited, "jobs without permissions").toEqual([])
  })
})
