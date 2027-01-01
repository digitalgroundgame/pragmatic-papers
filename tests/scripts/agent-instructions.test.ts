import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import {
  hasCurrentAgentRules,
  hasCurrentAgentUpgrade,
} from "next/dist/server/lib/generate-agent-files.js"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(__dirname, "../..")

// `--others --exclude-standard` adds files that exist in the working tree but are
// not staged yet, so a new guide is checked before `git add`. Gitignored files stay
// out, and CI (a committed checkout) sees the same list either way.
function listFiles(root: string): string[] {
  return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
}

const tracked = listFiles(ROOT)
const trackedDirs = new Set(
  tracked.flatMap((file) => {
    const parts = file.split("/")
    return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("/"))
  }),
)
const folders = tracked
  .filter((file) => /(^|\/)AGENTS\.md$/.test(file))
  .map((file) => path.dirname(file))

describe("agent instructions", () => {
  it("counts an untracked guide that is not ignored, and skips ignored files", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "agent-instructions-"))
    try {
      execFileSync("git", ["init", "-q"], { cwd: dir })
      mkdirSync(path.join(dir, "area"))
      writeFileSync(path.join(dir, ".gitignore"), "ignored.md\n")
      writeFileSync(path.join(dir, "AGENTS.md"), "# Root\n")
      writeFileSync(path.join(dir, "area", "AGENTS.md"), "# Area\n")
      writeFileSync(path.join(dir, "area", "CLAUDE.md"), "@AGENTS.md\n")
      writeFileSync(path.join(dir, "ignored.md"), "junk\n")

      const files = listFiles(dir)
      expect(files).toContain("area/AGENTS.md")
      expect(files).toContain("area/CLAUDE.md")
      expect(files).not.toContain("ignored.md")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each(folders)("%s has a CLAUDE.md that imports its AGENTS.md", (folder) => {
    const file = path.join(folder, "CLAUDE.md")
    expect(tracked).toContain(path.normalize(file))
    expect(readFileSync(path.join(ROOT, file), "utf8").trim()).toBe("@AGENTS.md")
  })

  // `next dev` rewrites these blocks when they differ, which dirties the tree.
  it("root AGENTS.md holds the blocks `next dev` writes", () => {
    expect(hasCurrentAgentRules(ROOT)).toBe(true)
    expect(hasCurrentAgentUpgrade(ROOT)).toBe(true)
  })

  // The root file loads in every session, whatever the task: a tour of one area belongs in
  // that area's AGENTS.md, which loads only there.
  it("keeps the root file short", () => {
    expect(statSync(path.join(ROOT, "AGENTS.md")).size).toBeLessThan(28_000)
  })

  describe("the root file", () => {
    const root = readFileSync(path.join(ROOT, "AGENTS.md"), "utf8")
    const guides = root.match(/^## Area guides and skills\n([\s\S]+?)^## /m)?.[1]

    it("lists every folder guide, and only folders that have one", () => {
      expect(guides, "no Area guides section").toBeDefined()
      const listed = [...guides!.matchAll(/^- `([^`]+)\/`(.*(?:\n {2}.*)*)/gm)].flatMap(
        ([, folder, rest]) => [
          folder!,
          ...[...rest!.matchAll(/`([a-z]+)\/`/g)].map(([, sub]) => `${folder}/${sub}`),
        ],
      )
      expect(listed.sort()).toEqual(folders.filter((folder) => folder !== ".").sort())
    })

    it("names skills that exist", () => {
      const skills = [...guides!.matchAll(/\*\*`([a-z-]+)`\*\*/g)].map(([, name]) => name)
      expect(skills.length).toBeGreaterThan(0)
      for (const name of skills) {
        expect(tracked).toContain(`.claude/skills/${name}/SKILL.md`)
      }
    })

    it("keeps the rules that hold everywhere", () => {
      const prose = root.replace(/\s+/g, " ")
      expect(prose).toContain("Never post `/reviewed` or `LGTM`")
      expect(prose).toContain("don't add a `Claude-Session:` trailer")
      expect(prose).toContain("needs a conventional-commit title")
      expect(prose).toContain("calls `revalidateForReaders`")
    })
  })

  // upstream-docs' references name paths in other projects' repos.
  const instructions = tracked.filter(
    (file) =>
      /(^|\/)AGENTS\.md$/.test(file) ||
      (/^\.claude\/skills\/.+\.md$/.test(file) && !file.includes("/references/")),
  )
  const REPO_PATH =
    /`((?:src|scripts|tests|\.github|\.claude|\.storybook|dockerfiles|cloudflare)\/[^`\s*<>{}$]*)`/g

  it.each(instructions)("%s names only paths that exist", (file) => {
    const missing = [...readFileSync(path.join(ROOT, file), "utf8").matchAll(REPO_PATH)]
      .map(([, name]) => name!.replace(/\/$/, "").replace(/[:#].*$/, ""))
      .filter((name) => !tracked.includes(name) && !trackedDirs.has(name))
    expect(missing).toEqual([])
  })
})
