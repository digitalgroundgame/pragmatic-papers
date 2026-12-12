import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeOctokit } from "./octokit"

import {
  commentBody,
  type Deps,
  imageFiles,
  lineChanged,
  main,
  MARKER,
  pagePaths,
  run,
  screenshotsLine,
  UPLOAD_URL,
} from "../../scripts/screenshots-pr"
import { table } from "../../scripts/screenshots"

const REPO = "digitalgroundgame/pragmatic-papers"
const SHA = "a".repeat(40)

describe("screenshotsLine", () => {
  it.each([
    ["Screenshots: / /articles/x", ["/", "/articles/x"]],
    ["**Screenshots:** `/` `/topics`", ["/", "/topics"]],
    ["- screenshots: /a, /b", ["/a", "/b"]],
    ["## Context\r\n\r\nScreenshots: /\r\n\r\n## Test Plan", ["/"]],
    ["Screenshots:", []],
  ])("reads %j", (body, paths) => expect(screenshotsLine(body)).toEqual(paths))

  it("ignores the word in prose and headings", () => {
    expect(screenshotsLine("## Screenshots\n\nAdds screenshots to the docs")).toBeNull()
  })
})

describe("pagePaths", () => {
  it("de-duplicates", () => {
    expect(pagePaths("Screenshots: / /a /")).toEqual(["/", "/a"])
  })

  it.each(["https://example.com/", "articles", "/a;rm", "/a$(x)", "/a|b", "/a)b"])(
    "refuses %j",
    (path) => expect(() => pagePaths(`Screenshots: ${path}`)).toThrow(/Not a page path/),
  )

  it("keeps query strings", () => {
    expect(pagePaths("Screenshots: /search?q=senate")).toEqual(["/search?q=senate"])
  })
})

describe("lineChanged", () => {
  it("is true when the line is added or its pages change", () => {
    expect(lineChanged("Text", "Text\n\nScreenshots: /")).toBe(true)
    expect(lineChanged("Screenshots: /", "Screenshots: / /a")).toBe(true)
  })

  it("is false for an edit elsewhere, or a removed line", () => {
    expect(lineChanged("Screenshots: /\n\nOld", "Screenshots: /\n\nNew")).toBe(false)
    expect(lineChanged("Screenshots: /", "**Screenshots:** `/`")).toBe(false)
    expect(lineChanged("Screenshots: /", "Text")).toBe(false)
  })
})

describe("table and comment", () => {
  const md = table(["/", "/articles/x"])

  it("links every image once", () => {
    expect(imageFiles(md)).toEqual([
      "screenshots/home-desktop-light.png",
      "screenshots/home-desktop-dark.png",
      "screenshots/home-phone-light.png",
      "screenshots/home-phone-dark.png",
      "screenshots/articles-x-desktop-light.png",
      "screenshots/articles-x-desktop-dark.png",
      "screenshots/articles-x-phone-light.png",
      "screenshots/articles-x-phone-dark.png",
    ])
  })

  it("swaps files for their uploaded URLs under the marker", () => {
    const urls = Object.fromEntries(imageFiles(md).map((file, i) => [file, `https://img/${i}`]))
    const body = commentBody(md, SHA, urls)
    expect(body.startsWith(MARKER)).toBe(true)
    expect(body).toContain(SHA)
    expect(body).toContain("![/, Desktop, light](https://img/0)")
    expect(body).not.toContain("(screenshots/")
  })
})

interface Call {
  method: string
  url: string
  body?: unknown
}

function harness(answer: (call: Call) => Response | undefined) {
  const calls: Call[] = []
  const logs: string[] = []
  const outputs: Record<string, string> = {}
  const summary: string[] = []
  const record = async (url: string, init: RequestInit = {}) => {
    const body =
      typeof init.body === "string"
        ? (JSON.parse(init.body) as unknown)
        : init.body
          ? "<binary>"
          : undefined
    const call = { method: init.method ?? "GET", url, body }
    calls.push(call)
    return answer(call) ?? new Response("not found", { status: 404 })
  }
  const deps: Deps = {
    github: fakeOctokit(record),
    log: (message) => logs.push(message),
    output: (name, value) => (outputs[name] = value),
    summary: (markdown) => summary.push(markdown),
    readFile: (path) =>
      Buffer.from(path.endsWith("comment.md") ? table(["/"]) : `png ${path}`, "utf8"),
    fetch: record as typeof fetch,
  }
  return { deps, calls, logs, outputs, summary }
}

const json = (value: unknown) => new Response(JSON.stringify(value))

function pull(body: string, fullName = REPO) {
  return json({ body, head: { sha: SHA, ref: "feat/x", repo: { full_name: fullName } } })
}

describe("resolve", () => {
  const ENV = { GITHUB_REPOSITORY: REPO, PR_NUMBER: "42" }

  function github(body: string, state = "success", fullName = REPO) {
    return ({ url }: Call) => {
      if (url.endsWith("/pulls/42")) return pull(body, fullName)
      if (url.includes("/deployments?")) return json([{ id: 7, sha: SHA }])
      if (url.includes("/deployments/7/statuses"))
        return json([{ state, environment_url: "https://pr-42.pragmaticpapers.com" }])
      return undefined
    }
  }

  it("outputs the pages and the live preview's URL", async () => {
    const h = harness(github("Screenshots: / /topics"))
    expect(await main(["resolve"], ENV, h.deps)).toBe(0)
    expect(h.outputs).toEqual({
      number: "42",
      sha: SHA,
      url: "https://pr-42.pragmaticpapers.com",
      paths: "/ /topics",
    })
    expect(h.calls.find((c) => c.url.includes("/deployments?"))?.url).toContain(
      "environment=Preview",
    )
  })

  it("skips without a Screenshots line", async () => {
    const h = harness(github("## Context"))
    expect(await main(["resolve"], ENV, h.deps)).toBe(0)
    expect(h.outputs).toEqual({ skip: "true" })
  })

  it("skips while the preview isn't up", async () => {
    const h = harness(github("Screenshots: /", "in_progress"))
    expect(await main(["resolve"], ENV, h.deps)).toBe(0)
    expect(h.outputs).toEqual({ skip: "true" })
    expect(h.logs.join()).toContain("isn't up")
  })

  it("skips a fork's PR", async () => {
    const h = harness(github("Screenshots: /", "success", "someone/fork"))
    expect(await main(["resolve"], ENV, h.deps)).toBe(0)
    expect(h.outputs).toEqual({ skip: "true" })
  })

  it("fails on a path that isn't a page", async () => {
    const h = harness(github("Screenshots: https://evil.example/"))
    expect(await main(["resolve"], ENV, h.deps)).toBe(1)
    expect(h.logs.join()).toContain("Not a page path")
  })
})

describe("post", () => {
  const ENV = {
    GITHUB_REPOSITORY: REPO,
    PR_NUMBER: "42",
    SHA,
    REPOSITORY_ID: "123",
    SCREENSHOTS_DIR: "/tmp/run/screenshots",
    UPLOAD_TOKEN: "person-token",
  }

  function github(comments: { id: number; body: string }[] = []) {
    let n = 0
    return ({ method, url }: Call) => {
      if (url.startsWith(UPLOAD_URL))
        return json({ url: `https://github.com/user-attachments/assets/${n++}` })
      if (method === "GET" && url.includes("/issues/42/comments")) return json(comments)
      if (method === "POST" && url.endsWith("/issues/42/comments")) return json({ id: 99 })
      if (method === "DELETE") return new Response(null, { status: 204 })
      return undefined
    }
  }

  it("uploads with the person's token, then comments with the bot's Octokit", async () => {
    const h = harness(github())
    const uploads: RequestInit[] = []
    const fetch = h.deps.fetch
    h.deps.fetch = (async (url: string, init: RequestInit) => {
      uploads.push(init)
      return fetch(url, init)
    }) as typeof globalThis.fetch
    expect(await main(["post"], ENV, h.deps)).toBe(0)

    const uploadCalls = h.calls.filter((c) => c.url.startsWith(UPLOAD_URL))
    expect(uploadCalls).toHaveLength(4)
    expect(uploadCalls[0]!.url).toContain("name=home-desktop-light.png")
    expect(uploadCalls[0]!.url).toContain("repository_id=123")
    expect(new Headers(uploads[0]!.headers).get("Authorization")).toBe("Bearer person-token")

    const posted = h.calls.find((c) => c.method === "POST" && c.url.endsWith("/issues/42/comments"))
    const body = (posted?.body as { body: string }).body
    expect(body.startsWith(MARKER)).toBe(true)
    expect(body).toContain("(https://github.com/user-attachments/assets/0)")
    expect(body).not.toContain("(screenshots/")
  })

  it("replaces only its own earlier comment, after posting the new one", async () => {
    const h = harness(
      github([
        { id: 1, body: `${MARKER}\n## Screenshots` },
        { id: 2, body: "Looks good" },
      ]),
    )
    expect(await main(["post"], ENV, h.deps)).toBe(0)
    const writes = h.calls.filter((c) => c.method !== "GET" && !c.url.startsWith(UPLOAD_URL))
    expect(
      writes.map((c) => `${c.method} ${c.url.replace(/^.*\/repos\/[^/]+\/[^/]+/, "")}`),
    ).toEqual(["POST /issues/42/comments", "DELETE /issues/comments/1"])
  })

  it("posts nothing without SCREENSHOTS_TOKEN, and passes", async () => {
    const h = harness(github())
    expect(await main(["post"], { ...ENV, UPLOAD_TOKEN: "" }, h.deps)).toBe(0)
    expect(h.calls).toEqual([])
    expect(h.summary.join()).toContain("SCREENSHOTS_TOKEN is not set")
  })

  it("fails without posting when an upload is refused", async () => {
    const h = harness(({ url }) =>
      url.startsWith(UPLOAD_URL) ? new Response("Not Found", { status: 404 }) : undefined,
    )
    expect(await main(["post"], ENV, h.deps)).toBe(1)
    expect(h.calls.filter((c) => c.url.startsWith(UPLOAD_URL))).toHaveLength(1)
    expect(h.calls.some((c) => c.method === "POST" && c.url.includes("/comments"))).toBe(false)
    expect(h.logs.join()).toContain("Uploading home-desktop-light.png failed: 404")
  })
})

describe("changed", () => {
  it("says to take them when the line changed", async () => {
    const h = harness(() => undefined)
    expect(
      await main(["changed"], { BODY: "Screenshots: / /a", OLD_BODY: "Screenshots: /" }, h.deps),
    ).toBe(0)
    expect(h.outputs).toEqual({ take: "true" })
  })

  it("doesn't for an edit elsewhere", async () => {
    const h = harness(() => undefined)
    await main(["changed"], { BODY: "Screenshots: /\n\nNew", OLD_BODY: "Screenshots: /" }, h.deps)
    expect(h.outputs).toEqual({ take: "false" })
  })
})

describe("post's upload errors", () => {
  const ENV = {
    GITHUB_REPOSITORY: REPO,
    PR_NUMBER: "42",
    SHA,
    REPOSITORY_ID: "123",
    SCREENSHOTS_DIR: "/tmp/run/screenshots",
    UPLOAD_TOKEN: "person-token",
  }

  it("tries an upload again after a server error", async () => {
    let attempts = 0
    const h = harness(({ method, url }) => {
      if (url.startsWith(UPLOAD_URL)) {
        attempts++
        return attempts === 1
          ? new Response("Bad Gateway", { status: 502 })
          : json({ url: `https://github.com/user-attachments/assets/${attempts}` })
      }
      if (method === "GET" && url.includes("/issues/42/comments")) return json([])
      if (method === "POST") return json({ id: 99 })
      return undefined
    })
    expect(await main(["post"], ENV, h.deps)).toBe(0)
    expect(attempts).toBe(5)
  })

  it("gives up after three server errors", async () => {
    const h = harness(({ url }) =>
      url.startsWith(UPLOAD_URL) ? new Response("Unavailable", { status: 503 }) : undefined,
    )
    expect(await main(["post"], ENV, h.deps)).toBe(1)
    expect(h.calls.filter((c) => c.url.startsWith(UPLOAD_URL))).toHaveLength(3)
    expect(h.logs.join()).toContain("503 Unavailable")
  })

  it("fails when GitHub answers without a URL", async () => {
    const h = harness(({ url }) => (url.startsWith(UPLOAD_URL) ? json({}) : undefined))
    expect(await main(["post"], ENV, h.deps)).toBe(1)
    expect(h.logs.join()).toContain("no url in the answer")
  })
})

describe("main", () => {
  it("prints usage for an unknown command", async () => {
    const h = harness(() => undefined)
    expect(await main(["nope"], {}, h.deps)).toBe(2)
    expect(h.logs).toEqual(["Usage: screenshots-pr.ts changed|resolve|post"])
  })

  it("fails on a PR number that isn't one", async () => {
    const h = harness(() => undefined)
    expect(await main(["resolve"], { GITHUB_REPOSITORY: REPO, PR_NUMBER: "1; rm" }, h.deps)).toBe(1)
    expect(h.logs.join()).toContain('Not a PR number: "1; rm"')
  })

  it("names a missing variable", async () => {
    const h = harness(() => undefined)
    expect(await main(["resolve"], { PR_NUMBER: "42" }, h.deps)).toBe(1)
    expect(h.logs.join()).toContain("Missing required env var GITHUB_REPOSITORY")
  })
})

describe("run", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("reads the workflow's env and writes its step outputs", async () => {
    const output = join(mkdtempSync(join(tmpdir(), "screenshots-pr-")), "output")
    vi.stubEnv("GITHUB_OUTPUT", output)
    vi.stubEnv("BODY", "Screenshots: /topics")
    vi.stubEnv("OLD_BODY", "")
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true)
    try {
      const code = await run({ github: fakeOctokit(async () => new Response()), args: ["changed"] })
      expect(code).toBe(0)
    } finally {
      write.mockRestore()
    }
    expect(readFileSync(output, "utf8")).toBe("take=true\n")
  })
})
