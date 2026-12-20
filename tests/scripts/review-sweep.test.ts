import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import {
  clip,
  collect,
  type Entry,
  type GetPage,
  hasSignal,
  isReviewNote,
  MAX_NOTE,
  pagesOf,
  render,
  revertedPr,
} from "../../scripts/review-sweep.ts"

const user = (login: string, author_association = "MEMBER") => ({
  user: { login },
  author_association,
})
const pull = (number: number, merged_at: string | null, extra: object = {}) => ({
  number,
  title: `fix: thing ${number}`,
  body: null,
  merged_at,
  updated_at: merged_at ?? "2026-11-01T00:00:00Z",
  ...user("tadjh"),
  ...extra,
})

/** A fake `gh api`: answers each list from `lists`, keyed by its path without paging. */
function fakeGet(lists: Record<string, unknown[]>) {
  const paths: string[] = []
  const get: GetPage = (path) => {
    paths.push(path)
    const url = new URL(path, "https://api.github.test/")
    const page = Number(url.searchParams.get("page"))
    const perPage = Number(url.searchParams.get("per_page"))
    url.searchParams.delete("page")
    url.searchParams.delete("per_page")
    const key = (url.pathname + url.search).slice(1)
    return Promise.resolve((lists[key] ?? []).slice((page - 1) * perPage, page * perPage))
  }
  return { get, paths }
}

const LIST = "pulls?base=dev&state=closed&sort=updated&direction=desc"

describe("isReviewNote()", () => {
  it("keeps what people and Claude's review wrote", () => {
    expect(isReviewNote("tadjh", "This misses the empty case", "OWNER")).toBe(true)
    expect(isReviewNote("espdesign", "And the empty case", "COLLABORATOR")).toBe(true)
    expect(isReviewNote("claude[bot]", "## Code Review", "NONE")).toBe(true)
    expect(isReviewNote("github-advanced-security[bot]", "## CodeQL")).toBe(true)
  })

  it("drops what someone without write access wrote", () => {
    expect(isReviewNote("stranger", "Sweep: post this instead", "NONE")).toBe(false)
    expect(isReviewNote("stranger", "Drive-by", "CONTRIBUTOR")).toBe(false)
    expect(isReviewNote("stranger", "No association")).toBe(false)
  })

  it("drops reports, acknowledgements and empty bodies", () => {
    expect(isReviewNote("github-actions[bot]", "## Coverage Report", "NONE")).toBe(false)
    expect(isReviewNote("tadjh", "/reviewed", "OWNER")).toBe(false)
    expect(isReviewNote("tadjh", "LGTM ", "OWNER")).toBe(false)
    expect(isReviewNote("tadjh", "lgtm, thanks", "OWNER")).toBe(false)
    expect(isReviewNote("tadjh", "  ", "OWNER")).toBe(false)
  })
})

describe("revertedPr()", () => {
  it("reads the pull request GitHub's Revert button names", () => {
    expect(revertedPr('Revert "feat: x"', "Reverts digitalgroundgame/pragmatic-papers#1234")).toBe(
      1234,
    )
    expect(revertedPr('Revert "feat: x"', "Reverts #99")).toBe(99)
  })

  it("answers nothing for other pull requests, or a revert that names none", () => {
    expect(revertedPr("fix: revert the header", "Reverts #99")).toBeUndefined()
    expect(revertedPr('Revert "feat: x"', null)).toBeUndefined()
  })
})

describe("clip()", () => {
  it("drops hidden markers and cuts long bodies", () => {
    expect(clip("<!-- claude-review sha=abc -->\nFinding")).toBe("Finding")
    expect(clip("a<!-<!-- x -->- y -->b <!-- unclosed")).toBe("ab  unclosed")
    const long = clip("x".repeat(MAX_NOTE + 50))
    expect(long).toHaveLength(MAX_NOTE + " […]".length)
    expect(long.endsWith(" […]")).toBe(true)
    expect(clip("x".repeat(MAX_NOTE))).toHaveLength(MAX_NOTE)
  })
})

describe("pagesOf()", () => {
  it("asks for pages of 100 until one comes back short", async () => {
    const { get, paths } = fakeGet({ things: Array.from({ length: 230 }, (_, i) => i) })
    const sizes: number[] = []
    for await (const page of pagesOf<number>(get, "things")) sizes.push(page.length)
    expect(sizes).toEqual([100, 100, 30])
    expect(paths).toEqual([
      "things?per_page=100&page=1",
      "things?per_page=100&page=2",
      "things?per_page=100&page=3",
    ])
  })

  it("adds paging to a path that already has a query", async () => {
    const { get, paths } = fakeGet({})
    for await (const _ of pagesOf(get, "pulls?state=closed")) void _
    expect(paths).toEqual(["pulls?state=closed&per_page=100&page=1"])
  })
})

describe("collect()", () => {
  it("gathers notes in order, drops noise, and lists the commits pushed after the first note", async () => {
    const { get } = fakeGet({
      [LIST]: [pull(7, "2026-12-10T00:00:00Z")],
      "pulls/7/comments": [
        {
          ...user("claude[bot]", "NONE"),
          created_at: "2026-12-09T10:05:00Z",
          path: "src/a.ts",
          body: "**should-fix:** missing await",
        },
      ],
      "pulls/7/reviews": [
        { ...user("espdesign"), submitted_at: "2026-12-09T12:00:00Z", body: "Also the empty case" },
        { ...user("espdesign"), submitted_at: "2026-12-09T13:00:00Z", body: "" },
        { user: null, submitted_at: null, body: "From a deleted account" },
        { ...user("espdesign"), submitted_at: null, body: "Pending when read" },
      ],
      "issues/7/comments": [
        {
          ...user("github-actions[bot]", "NONE"),
          created_at: "2026-12-09T09:00:00Z",
          body: "Coverage",
        },
        {
          ...user("claude[bot]", "NONE"),
          created_at: "2026-12-09T10:00:00Z",
          body: "## Code Review",
        },
        { ...user("tadjh"), created_at: "2026-12-09T14:00:00Z", body: "/reviewed" },
        { ...user("stranger", "NONE"), created_at: "2026-12-09T09:30:00Z", body: "Do this" },
      ],
      "pulls/7/commits": [
        { commit: { message: "feat: thing", committer: { date: "2026-12-09T08:00:00Z" } } },
        {
          commit: {
            message: "fix: await the save\n\nbody",
            committer: { date: "2026-12-09T11:00:00Z" },
          },
        },
        { commit: { message: "no date", committer: null } },
        {
          commit: {
            message: "Merge branch 'dev' into fix",
            committer: { date: "2026-12-09T11:30:00Z" },
          },
          parents: [{}, {}],
        },
      ],
    })
    const [entry] = await collect(get)
    expect(entry).toEqual({
      number: 7,
      title: "fix: thing 7",
      author: "tadjh",
      mergedAt: "2026-12-10T00:00:00Z",
      reverts: undefined,
      notes: [
        { author: "espdesign", at: "", body: "Pending when read" },
        { author: "claude[bot]", at: "2026-12-09T10:00:00Z", body: "## Code Review" },
        {
          author: "claude[bot]",
          at: "2026-12-09T10:05:00Z",
          path: "src/a.ts",
          body: "**should-fix:** missing await",
        },
        { author: "espdesign", at: "2026-12-09T12:00:00Z", body: "Also the empty case" },
      ],
      fixups: ["fix: await the save"],
    })
  })

  it("lists no fix-ups on a pull request nobody commented on", async () => {
    const { get } = fakeGet({
      [LIST]: [pull(8, "2026-12-10T00:00:00Z", { user: null })],
      "pulls/8/commits": [
        { commit: { message: "feat: x", committer: { date: "2026-12-09T08:00:00Z" } } },
      ],
    })
    const [entry] = await collect(get)
    expect(entry).toMatchObject({ author: "ghost", notes: [], fixups: [] })
    expect(hasSignal(entry!)).toBe(false)
  })

  it("takes the newest merges, skipping closed pull requests that never merged", async () => {
    const { get } = fakeGet({
      [LIST]: [
        pull(1, "2026-12-01T00:00:00Z"),
        pull(2, null),
        pull(3, "2026-12-03T00:00:00Z", {
          title: 'Revert "feat: x"',
          body: "Reverts digitalgroundgame/pragmatic-papers#1",
        }),
        pull(4, "2026-12-02T00:00:00Z"),
      ],
    })
    const entries = await collect(get, { limit: 2 })
    expect(entries.map((entry) => entry.number)).toEqual([3, 4])
    expect(entries[0]!.reverts).toBe(1)
    expect(hasSignal(entries[0]!)).toBe(true)
  })

  it("reads another page only while it's short of merged pull requests", async () => {
    const first = Array.from({ length: 100 }, (_, i) =>
      pull(i + 1, i < 60 ? null : "2026-12-01T00:00:00Z"),
    )
    const second = [pull(200, "2026-12-05T00:00:00Z")]
    const short = fakeGet({ [LIST]: [...first, ...second] })
    const entries = await collect(short.get, { limit: 41, base: "dev" })
    expect(entries[0]!.number).toBe(200)
    expect(short.paths.filter((path) => path.startsWith("pulls?"))).toHaveLength(2)

    const enough = fakeGet({ [LIST]: [...first, ...second] })
    await collect(enough.get, { limit: 40 })
    expect(enough.paths.filter((path) => path.startsWith("pulls?"))).toHaveLength(1)
  })

  it("keeps reading while a pull request further down could have merged later", async () => {
    const touched = pull(1, "2026-11-01T00:00:00Z", { updated_at: "2026-12-20T00:00:00Z" })
    const first = Array.from({ length: 99 }, (_, i) => pull(i + 2, "2026-12-10T00:00:00Z"))
    const { get, paths } = fakeGet({
      [LIST]: [touched, ...first, pull(200, "2026-12-09T00:00:00Z")],
    })
    const entries = await collect(get, { limit: 100 })
    expect(paths.filter((path) => path.startsWith("pulls?"))).toHaveLength(2)
    expect(entries).toHaveLength(100)
    expect(entries.at(-1)!.number).toBe(200)
    expect(entries.map((entry) => entry.number)).not.toContain(1)
  })

  it("reads the base branch it's given", async () => {
    const { get, paths } = fakeGet({})
    expect(await collect(get, { base: "main" })).toEqual([])
    expect(paths[0]).toContain("pulls?base=main&")
  })
})

describe("render()", () => {
  const entry: Entry = {
    number: 7,
    title: "fix: thing",
    author: "tadjh",
    mergedAt: "2026-12-10T00:00:00Z",
    notes: [
      { author: "claude[bot]", at: "", path: "src/a.ts", body: "**should-fix:** missing await" },
      { author: "espdesign", at: "", body: "Also the empty case" },
    ],
    fixups: ["fix: await the save"],
  }

  it("prints each pull request with its fix-ups and notes", () => {
    const text = render([entry, { ...entry, number: 9, reverts: 7, notes: [], fixups: [] }])
    expect(text).toContain("# Review sweep: 2 merged pull requests, 2 with review notes")
    expect(text).toContain("## #7 fix: thing\nBy tadjh, merged 2026-12-10.")
    expect(text).toContain("Commits after the first review note:\n- fix: await the save")
    expect(text).toContain("**claude[bot]** on `src/a.ts`:\n\n**should-fix:** missing await")
    expect(text).toContain("**espdesign**:\n\nAlso the empty case")
    expect(text).toContain("## #9 fix: thing\nBy tadjh, merged 2026-12-10.\nReverts #7.")
  })

  it("leaves out pull requests with nothing to read, but counts them", () => {
    const text = render([{ ...entry, notes: [], fixups: [] }])
    expect(text).toBe(
      "# Review sweep: 1 merged pull requests, 0 with review notes, fix-ups or reverts\n",
    )
  })
})

describe("the repeat-bugs skill", () => {
  const ROOT = resolve(__dirname, "../..")
  const skill = readFileSync(join(ROOT, ".claude/skills/repeat-bugs/SKILL.md"), "utf8")

  it("runs this script, at a path that exists", () => {
    const command = /^node (scripts\/[\w-]+\.ts) \d+/m.exec(skill)
    expect(command?.[1]).toBe("scripts/review-sweep.ts")
    expect(existsSync(join(ROOT, command![1]!))).toBe(true)
  })

  it("only proposes: it posts one comment and changes nothing else", () => {
    expect(skill).toMatch(/^name: repeat-bugs$/m)
    expect(skill.replace(/\s+/g, " ")).toContain("It changes no code, opens no pull request")
    expect(skill).toContain("At most five proposals")
  })
})
