import { readFileSync } from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { parse } from "yaml"

import { main, saysWhyNoDocs } from "../../scripts/pr-docs"

const root = path.resolve(import.meta.dirname, "../..")

function check(title: string, { body = "", files = ["src/app/page.tsx"] } = {}) {
  const lines: string[] = []
  const code = main({ title, body, files: () => files }, (line) => lines.push(line))
  return { code, output: lines.join("\n") }
}

describe("main", () => {
  it.each(["feat: add likes", "feat(likes)!: add likes", "Feat: add likes"])(
    "fails %s with no help doc",
    (title) => {
      const { code, output } = check(title)
      expect(code).toBe(1)
      expect(output).toMatch(/^::error title=Help docs::/)
      expect(output).toContain("Docs: none, <reason>")
    },
  )

  it("passes a feat that changes a help doc", () => {
    expect(check("feat: add likes", { files: ["src/docs/community/likes.md"] }).code).toBe(0)
  })

  it("doesn't take a doc's picture or the docs plugin for a help doc", () => {
    const files = ["src/docs/community/likes-hero.webp", "src/plugins/docs/AGENTS.md"]
    expect(check("feat: add likes", { files }).code).toBe(1)
  })

  it("passes a feat that says why it has none", () => {
    expect(check("feat: add likes", { body: "Docs: none, behind a switch" }).code).toBe(0)
  })

  it.each(["fix: count likes", "Bump package.json to v2.12.0", 'Revert "feat: add likes"'])(
    "leaves %s alone, without reading its files",
    (title) => {
      const files = vi.fn(() => [])
      expect(main({ title, body: "", files }, vi.fn())).toBe(0)
      expect(files).not.toHaveBeenCalled()
    },
  )
})

describe("run as a script", () => {
  afterEach(() => {
    process.exitCode = undefined
    vi.doUnmock("node:child_process")
    vi.doUnmock("../../scripts/is-main")
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.resetModules()
  })

  async function run(listed: string, env: Record<string, string>) {
    const execFileSync = vi.fn((_command: string, _args: string[]) => listed)
    vi.resetModules()
    vi.doMock("node:child_process", () => ({ execFileSync }))
    vi.doMock("../../scripts/is-main", () => ({
      isMain: (url: string) => url.endsWith("/pr-docs.ts"),
    }))
    for (const name of ["PR_TITLE", "PR_BODY", "PR_NUMBER"]) vi.stubEnv(name, env[name])
    vi.stubEnv("GITHUB_REPOSITORY", "owner/repo")
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true)
    await import("../../scripts/pr-docs")
    return { code: process.exitCode, output: write.mock.calls.join(""), execFileSync }
  }

  it("reads the pull request's files, less the ones it deletes", async () => {
    const { code, execFileSync } = await run("src/app/page.tsx\nsrc/docs/site/likes.md\n", {
      PR_TITLE: "feat: add likes",
      PR_NUMBER: "12",
    })
    expect(code).toBe(0)
    const [command, args] = execFileSync.mock.calls[0]!
    expect(command).toBe("gh")
    expect(args).toContain("repos/owner/repo/pulls/12/files?per_page=100")
    expect(args).toContain("--paginate")
    expect(args.at(-1)).toContain('select(.status != "removed")')
  })

  it("fails when none of them is a help doc", async () => {
    const { code, output } = await run("src/app/page.tsx\n", {
      PR_TITLE: "feat: add likes",
      PR_NUMBER: "12",
    })
    expect(code).toBe(1)
    expect(output).toContain("::error title=Help docs::")
  })

  it("needs no title or description", async () => {
    const { code, execFileSync } = await run("", {})
    expect(code).toBe(0)
    expect(execFileSync).not.toHaveBeenCalled()
  })
})

describe("saysWhyNoDocs", () => {
  it.each([
    "Docs: none, only Storybook changes",
    "## Context\r\n\r\ndocs: None. Nobody sees it yet.\r\n",
    "Docs: none (internal)",
    "- Docs: none, internal",
    "<!-- A note -->\nDocs: none, internal",
    "**Docs:** none, internal",
  ])("accepts %j", (body) => {
    expect(saysWhyNoDocs(body)).toBe(true)
  })

  it.each([
    "",
    "Docs: none",
    "Docs: none,\nThe next paragraph",
    "Docs: none, <reason>",
    "Docs: nonetheless updated",
    "We could write Docs: none, because",
    "<!-- A note\nDocs: none, because\n-->",
    "<!-- Never closed\nDocs: none, because",
  ])("refuses %j", (body) => {
    expect(saysWhyNoDocs(body)).toBe(false)
  })

  it("isn't satisfied by the pull request template", () => {
    const template = readFileSync(path.join(root, ".github/pull_request_template.md"), "utf8")
    expect(template).toContain("Docs: none, <reason>")
    expect(saysWhyNoDocs(template)).toBe(false)
  })
})

describe("pr-title.yml", () => {
  interface Step {
    if?: string
    run?: string
    env?: Record<string, string>
  }
  const workflow = parse(
    readFileSync(path.join(root, ".github/workflows/pr-title.yml"), "utf8"),
  ) as { permissions: Record<string, string>; jobs: { title: { steps: Step[] } } }
  const step = workflow.jobs.title.steps.find(({ run }) => run === "node scripts/pr-docs.ts")

  it("hands the script the pull request, and a token that can read its files", () => {
    expect(step?.env).toEqual({
      GH_TOKEN: "${{ github.token }}",
      PR_TITLE: "${{ github.event.pull_request.title }}",
      PR_BODY: "${{ github.event.pull_request.body }}",
      PR_NUMBER: "${{ github.event.pull_request.number }}",
    })
    expect(workflow.permissions).toHaveProperty("pull-requests", "read")
  })

  it("runs only on a pull request into dev", () => {
    expect(step?.if).toContain("github.event_name == 'pull_request' && github.base_ref == 'dev'")
  })
})
