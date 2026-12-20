import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const ROOT = path.resolve(import.meta.dirname, "../..")
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8")

const TEMPLATES = ".github/ISSUE_TEMPLATE"
const forms = readdirSync(path.join(ROOT, TEMPLATES)).filter(
  (file) => file.endsWith(".yml") && file !== "config.yml",
)
const labels = new Set(
  (parse(read(".github/labels.yml")) as { name: string }[]).map((label) => label.name),
)

interface IssueForm {
  name?: string
  description?: string
  type?: string
  labels?: string[]
  body?: { type: string; id?: string; attributes?: Record<string, unknown> }[]
}

describe("issue forms", () => {
  it("has a form for each issue type", () => {
    const types = forms.map((file) => (parse(read(`${TEMPLATES}/${file}`)) as IssueForm).type)
    expect(types.sort()).toEqual(["Bug", "Feature", "Task"])
  })

  it.each(forms)("%s has the keys GitHub requires", (file) => {
    const form = parse(read(`${TEMPLATES}/${file}`)) as IssueForm
    expect(form.name).toEqual(expect.any(String))
    expect(form.description).toEqual(expect.any(String))
    expect(form.body?.some((block) => block.type !== "markdown")).toBe(true)
    const ids = form.body?.flatMap((block) => (block.id ? [block.id] : [])) ?? []
    expect(new Set(ids).size).toBe(ids.length)
  })

  // GitHub silently drops a label the repository doesn't have.
  it.each(forms)("%s only applies labels from labels.yml", (file) => {
    const form = parse(read(`${TEMPLATES}/${file}`)) as IssueForm
    for (const label of form.labels ?? []) expect(labels).toContain(label)
  })

  it("sends security reports to the private advisory form", () => {
    const config = parse(read(`${TEMPLATES}/config.yml`)) as {
      contact_links: { url: string }[]
    }
    expect(config.contact_links.map((link) => link.url)).toContain(
      "https://github.com/digitalgroundgame/pragmatic-papers/security/advisories/new",
    )
  })
})

describe("license", () => {
  it("package.json names the license in LICENSE", () => {
    const pkg = JSON.parse(read("package.json")) as { license: string }
    expect(pkg.license).toBe("AGPL-3.0-only")
    expect(read("LICENSE")).toMatch(/^\s*GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/)
  })
})
