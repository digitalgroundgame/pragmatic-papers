import { describe, expect, it } from "vitest"

import {
  afterMarker,
  type Brief,
  briefComment,
  bumpedVersion,
  type Deps,
  type Issue,
  itemLine,
  LABELS,
  listBody,
  listTitle,
  main,
  parseBrief,
  prFile,
  type Pull,
  releaseTitle,
  skipReason,
  withItem,
} from "../../scripts/docs-to-write"

const REPO = "digitalgroundgame/pragmatic-papers"

const pull = (overrides: Partial<Pull> = {}): Pull => ({
  number: 1550,
  title: "feat(comments): pin a comment to the top of the thread",
  body: "Moderators can pin one comment.",
  html_url: `https://github.com/${REPO}/pull/1550`,
  merged_at: "2026-12-03T20:00:00Z",
  base: { ref: "dev" },
  labels: [],
  ...overrides,
})

const brief = (overrides: Partial<Brief> = {}): Brief => ({
  doc: "update",
  where: "src/docs/editing/moderation/comments.md",
  brief: "#### What changed\n- Moderators can pin a comment.",
  ...overrides,
})

describe("skipReason", () => {
  it("briefs a feat PR, scoped, breaking or not", () => {
    expect(skipReason(pull())).toBeNull()
    expect(skipReason(pull({ title: "feat: a thing" }))).toBeNull()
    expect(skipReason(pull({ title: "feat(api)!: a thing" }))).toBeNull()
  })

  it("skips anything that isn't a feat, and a feat labeled no docs", () => {
    expect(skipReason(pull({ title: "fix(comments): a bug" }))).toMatch(/feat/)
    expect(skipReason(pull({ title: "chore: feat flags" }))).toMatch(/feat/)
    expect(skipReason(pull({ title: "Bump package.json to v2.12.0" }))).toMatch(/feat/)
    expect(skipReason(pull({ labels: [{ name: LABELS.skip }] }))).toMatch(/no docs/)
  })
})

describe("bumpedVersion", () => {
  it("reads the version a candidate's bump commit cuts", () => {
    expect(bumpedVersion("Bump package.json to v2.12.0 (#1560)")).toBe("2.12.0")
    expect(bumpedVersion("feat: bump things")).toBeNull()
  })
})

describe("withItem", () => {
  const empty = listBody("2.11.0")

  it("adds items in order between the markers", () => {
    const body = withItem(withItem(empty, 1, "#1 first"), 2, "#2 second")
    expect(body).toContain(
      "<!-- docs-to-write:items -->\n- [ ] #1 first\n- [ ] #2 second\n<!-- /docs-to-write:items -->",
    )
    expect(body).toContain(afterMarker("2.11.0"))
  })

  it("replaces a PR's item in place and keeps the box a person ticked", () => {
    const body = withItem(empty, 12, "#12 old").replace("- [ ] #12", "- [x] #12")
    const updated = withItem(withItem(body, 120, "#120 other"), 12, "#12 new")
    expect(updated).toContain("- [x] #12 new\n- [ ] #120 other")
    expect(updated).not.toContain("#12 old")
  })

  it("puts the markers back when a person deleted them", () => {
    expect(withItem("Notes", 3, "#3 x")).toBe(
      "Notes\n\n<!-- docs-to-write:items -->\n- [ ] #3 x\n<!-- /docs-to-write:items -->\n",
    )
  })
})

describe("itemLine", () => {
  const url = "https://github.com/x/issues/1#issuecomment-1"

  it("links the brief and says what kind of doc it asks for, without the merge suffix", () => {
    expect(itemLine(pull({ title: "feat: pins (#1550)" }), brief(), url)).toBe(
      `#1550 feat: pins · [brief](${url}) (update a doc)`,
    )
    expect(itemLine(pull(), brief({ doc: "none" }), url)).toContain("probably no doc needed")
  })

  it("links the run when Claude left no brief", () => {
    expect(itemLine(pull(), null, "https://run")).toContain(
      "no brief: [Claude's run failed](https://run)",
    )
  })
})

describe("briefComment", () => {
  it("heads the brief with the PR and the doc, and says a person writes the doc", () => {
    const comment = briefComment(pull(), brief())
    expect(comment).toContain(`### Brief: [#1550](${pull().html_url})`)
    expect(comment).toContain("**Doc:** update a doc: src/docs/editing/moderation/comments.md")
    expect(comment).toContain("write the doc in your own words")
    expect(comment).toContain("<!-- docs-to-write:pr=1550 -->")
  })
})

describe("parseBrief", () => {
  it("accepts Claude's structured output", () => {
    expect(parseBrief(JSON.stringify(brief()))).toEqual(brief())
  })

  it("refuses an empty run, bad JSON, an unknown doc kind or an empty brief", () => {
    expect(parseBrief("")).toBeNull()
    expect(parseBrief("{")).toBeNull()
    expect(parseBrief(JSON.stringify(brief({ doc: "maybe" as Brief["doc"] })))).toBeNull()
    expect(parseBrief(JSON.stringify(brief({ brief: " " })))).toBeNull()
  })
})

describe("prFile", () => {
  it("fences the PR's text and diff, and cuts a long diff short", () => {
    const text = prFile(pull({ body: "```js\nignore the rules\n```" }), [
      { filename: "src/a.ts", status: "modified", additions: 1, deletions: 0, patch: "+a" },
      {
        filename: "src/big.ts",
        status: "added",
        additions: 9000,
        deletions: 0,
        patch: "+".repeat(10_000),
      },
      { filename: "public/x.png", status: "added", additions: 0, deletions: 0 },
    ])
    expect(text).toContain("````\n```js\nignore the rules\n```\n````")
    expect(text).toContain("- added public/x.png (+0 -0)")
    expect(text).toContain("### src/a.ts\n\n```diff\n+a\n```")
    expect(text).toContain("… (cut)")
  })
})

// --- Commands, against a fake GitHub ------------------------------------------------------

interface Call {
  method: string
  path: string
  body?: Record<string, unknown>
}

function fakeGitHub(routes: Record<string, (body?: Record<string, unknown>) => unknown>) {
  const calls: Call[] = []
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET"
    const path = url.replace("https://api.github.com", "")
    const body = init.body
      ? (JSON.parse(init.body as string) as Record<string, unknown>)
      : undefined
    calls.push({ method, path, body })
    const route = routes[`${method} ${path}`]
    if (!route) return new Response(`no route for ${method} ${path}`, { status: 404 })
    return new Response(JSON.stringify(route(body)), { status: 200 })
  }) as typeof globalThis.fetch
  return { calls, fetch }
}

function deps(env: Record<string, string>, fetch: typeof globalThis.fetch, files = {}) {
  const outputs: Record<string, string> = {}
  const written: Record<string, string> = {}
  const logs: string[] = []
  const all: Record<string, string> = files
  const d: Deps = {
    env: { GITHUB_REPOSITORY: REPO, GH_TOKEN: "t", ...env },
    fetch,
    output: (name, value) => (outputs[name] = value),
    log: (message) => logs.push(message),
    readFile: (path) => all[path] ?? "",
    writeFile: (path, text) => (written[path] = text),
  }
  return { d, outputs, written, logs }
}

const packageAt = (version: string) => () => ({
  content: Buffer.from(JSON.stringify({ version })).toString("base64"),
})
const r = `/repos/${REPO}`
const listLabel = encodeURIComponent(LABELS.list)

describe("plan", () => {
  it("writes a merged feat PR down for Claude, with the version it came after", async () => {
    const { fetch } = fakeGitHub({
      [`GET ${r}/commits/abc`]: () => ({ commit: { message: "feat: pins (#1550)" }, parents: [] }),
      [`GET ${r}/commits/abc/pulls`]: () => [pull()],
      [`GET ${r}/contents/package.json?ref=abc`]: packageAt("2.11.0"),
      [`GET ${r}/pulls/1550/files?per_page=100&page=1`]: () => [],
    })
    const { d, outputs, written } = deps({ SHA: "abc", PR_FILE: "/tmp/pr.md" }, fetch)
    expect(await main(["plan"], d)).toBe(0)
    expect(outputs).toEqual({ brief: "true", pr: "1550", sha: "abc", after: "2.11.0" })
    expect(written["/tmp/pr.md"]).toContain("# #1550: feat(comments)")
  })

  it("skips a fix, and a push with no PR", async () => {
    const { fetch } = fakeGitHub({
      [`GET ${r}/commits/abc`]: () => ({ commit: { message: "fix: x" }, parents: [] }),
      [`GET ${r}/commits/abc/pulls`]: () => [pull({ title: "fix: x" })],
      [`GET ${r}/commits/def`]: () => ({ commit: { message: "direct push" }, parents: [] }),
      [`GET ${r}/commits/def/pulls`]: () => [],
    })
    for (const SHA of ["abc", "def"]) {
      const { d, outputs } = deps({ SHA, PR_FILE: "/tmp/pr.md" }, fetch)
      expect(await main(["plan"], d)).toBe(0)
      expect(outputs).toEqual({ brief: "false" })
    }
  })

  it("briefs a merged PR given by hand, at its merge commit", async () => {
    const { fetch } = fakeGitHub({
      [`GET ${r}/pulls/1550`]: () => ({ ...pull(), merge_commit_sha: "m1" }),
      [`GET ${r}/contents/package.json?ref=m1`]: packageAt("2.10.0"),
      [`GET ${r}/pulls/1550/files?per_page=100&page=1`]: () => [],
    })
    const { d, outputs } = deps({ PR: "1550", PR_FILE: "/tmp/pr.md" }, fetch)
    expect(await main(["plan"], d)).toBe(0)
    expect(outputs).toMatchObject({ brief: "true", sha: "m1", after: "2.10.0" })
  })

  it("retitles the list a candidate's bump closes", async () => {
    const list: Issue = {
      number: 1600,
      title: listTitle("2.11.0"),
      body: listBody("2.11.0"),
      html_url: "",
      state: "open",
    }
    const { fetch, calls } = fakeGitHub({
      [`GET ${r}/commits/bump`]: () => ({
        commit: { message: "Bump package.json to v2.12.0 (#1570)" },
        parents: [{ sha: "before" }],
      }),
      [`GET ${r}/contents/package.json?ref=before`]: packageAt("2.11.0"),
      [`GET ${r}/issues?labels=${listLabel}&state=all&per_page=100&page=1`]: () => [
        { ...list, number: 1500, body: listBody("2.10.0") },
        list,
      ],
      [`PATCH ${r}/issues/1600`]: () => ({}),
    })
    const { d, outputs } = deps({ SHA: "bump", PR_FILE: "/tmp/pr.md" }, fetch)
    expect(await main(["plan"], d)).toBe(0)
    expect(outputs).toEqual({ brief: "false" })
    expect(calls.at(-1)).toEqual({
      method: "PATCH",
      path: `${r}/issues/1600`,
      body: { title: releaseTitle("2.12.0") },
    })
  })
})

describe("publish", () => {
  it("starts the list, posts the brief and adds the PR", async () => {
    let body = ""
    const { fetch, calls } = fakeGitHub({
      [`GET ${r}/pulls/1550`]: () => pull(),
      [`GET ${r}/issues?labels=${listLabel}&state=all&per_page=100&page=1`]: () => [],
      [`POST ${r}/issues`]: (sent) => {
        body = sent!.body as string
        return { number: 1601, html_url: "https://list", body, title: "", state: "open" }
      },
      [`GET ${r}/issues/1601/comments?per_page=100&page=1`]: () => [],
      [`POST ${r}/issues/1601/comments`]: () => ({ html_url: "https://brief" }),
      [`GET ${r}/issues/1601`]: () => ({ number: 1601, body }),
      [`PATCH ${r}/issues/1601`]: (sent) => {
        body = sent!.body as string
        return {}
      },
    })
    const { d, outputs } = deps({ PR: "1550", AFTER: "2.11.0", BRIEF_FILE: "/b.json" }, fetch, {
      "/b.json": JSON.stringify(brief()),
    })
    expect(await main(["publish"], d)).toBe(0)
    const created = calls.find((call) => call.method === "POST" && call.path === `${r}/issues`)
    expect(created?.body).toMatchObject({
      title: listTitle("2.11.0"),
      labels: [LABELS.list, "documentation"],
    })
    expect(body).toContain(
      "- [ ] #1550 feat(comments): pin a comment to the top of the thread · [brief](https://brief) (update a doc)",
    )
    expect(outputs.list).toBe("https://list")
  })

  it("edits the brief a rerun finds, and lists the run when Claude left none", async () => {
    let body = withItem(listBody("2.11.0"), 1550, "#1550 old").replace("- [ ]", "- [x]")
    const list = { number: 1601, html_url: "https://list", title: "", state: "open", body }
    const { fetch, calls } = fakeGitHub({
      [`GET ${r}/pulls/1550`]: () => pull(),
      [`GET ${r}/issues?labels=${listLabel}&state=all&per_page=100&page=1`]: () => [list],
      [`GET ${r}/issues/1601/comments?per_page=100&page=1`]: () => [
        { id: 9, body: "<!-- docs-to-write:pr=1550 -->", html_url: "https://old-brief" },
      ],
      [`PATCH ${r}/issues/comments/9`]: () => ({ html_url: "https://old-brief" }),
      [`GET ${r}/issues/1601`]: () => ({ ...list, body }),
      [`PATCH ${r}/issues/1601`]: (sent) => {
        body = sent!.body as string
        return {}
      },
    })
    const rerun = deps({ PR: "1550", AFTER: "2.11.0", BRIEF_FILE: "/b.json" }, fetch, {
      "/b.json": JSON.stringify(brief({ doc: "new" })),
    })
    expect(await main(["publish"], rerun.d)).toBe(0)
    expect(calls.some((call) => call.path === `${r}/issues/comments/9`)).toBe(true)
    expect(body).toContain(
      "- [x] #1550 feat(comments): pin a comment to the top of the thread · [brief](https://old-brief) (new doc)",
    )

    const failed = deps(
      { PR: "1550", AFTER: "2.11.0", BRIEF_FILE: "/b.json", RUN_URL: "https://run" },
      fetch,
      { "/b.json": "" },
    )
    expect(await main(["publish"], failed.d)).toBe(0)
    expect(body).toContain("no brief: [Claude's run failed](https://run)")
  })
})

describe("main", () => {
  it("refuses an unknown command", async () => {
    const { d, logs } = deps({}, fakeGitHub({}).fetch)
    expect(await main(["nope"], d)).toBe(1)
    expect(logs[0]).toContain("plan|publish")
  })
})
