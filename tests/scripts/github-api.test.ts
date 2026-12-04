import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, normalize, relative, resolve } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { parse } from "yaml"

import { API, GithubApiError, githubClient } from "../../scripts/github-api"

const ROOT = resolve(__dirname, "../..")

const respond = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status })

describe("githubClient", () => {
  it("calls this repository's API for a path, with the token and JSON", async () => {
    const fetch = vi.fn(async () => respond({ number: 1 }))
    const gh = githubClient({ repo: "o/r", token: "t", fetch })
    expect(await gh.json("/issues", { method: "POST", body: { title: "Hi" } })).toEqual({
      number: 1,
    })
    expect(fetch).toHaveBeenCalledWith(`${API}/repos/o/r/issues`, {
      method: "POST",
      body: '{"title":"Hi"}',
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        Authorization: "Bearer t",
        "Content-Type": "application/json",
      },
    })
  })

  it("takes a full URL for the rest of the API, and sends no token it wasn't given", async () => {
    const fetch = vi.fn(async () => respond({ items: [] }))
    await githubClient({ repo: "o/r", fetch }).json(`${API}/search/issues?q=x`)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${API}/search/issues?q=x`)
    expect(init.headers).not.toHaveProperty("Authorization")
    expect(init.headers).not.toHaveProperty("Content-Type")
  })

  it("asks for a file's raw contents", async () => {
    const fetch = vi.fn(async () => new Response("text"))
    const res = await githubClient({ repo: "o/r", fetch }).request("/contents/a.md", {
      accept: "raw",
    })
    expect(await res.text()).toBe("text")
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).toHaveProperty("Accept", "application/vnd.github.raw")
  })

  it("reads 204 No Content as null", async () => {
    const gh = githubClient({ repo: "o/r", fetch: async () => respond(null, 204) })
    expect(await gh.json("/x", { method: "DELETE" })).toBeNull()
  })

  it("throws the status, method, URL without its query, and the start of the answer", async () => {
    const gh = githubClient({
      repo: "o/r",
      fetch: async () => new Response("x".repeat(600), { status: 422 }),
    })
    const error = await gh.json("/pulls?state=open").catch((err: unknown) => err)
    expect(error).toBeInstanceOf(GithubApiError)
    expect(error).toHaveProperty("status", 422)
    expect((error as Error).message).toBe(`GET ${API}/repos/o/r/pulls → 422: ${"x".repeat(500)}`)
  })

  it("reads every page of a list, and stops at maxPages", async () => {
    const page = (n: number) => Array.from({ length: n }, (_, i) => i)
    const fetch = vi.fn(async (url: string) =>
      respond(url.endsWith("page=3") ? page(5) : page(100)),
    ) as unknown as typeof globalThis.fetch
    const gh = githubClient({ repo: "o/r", fetch })
    expect(await gh.pages("/issues?state=all")).toHaveLength(205)
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      `${API}/repos/o/r/issues?state=all&per_page=100&page=1`,
      `${API}/repos/o/r/issues?state=all&per_page=100&page=2`,
      `${API}/repos/o/r/issues?state=all&per_page=100&page=3`,
    ])
    expect(await gh.pages("/pulls", { maxPages: 1 })).toHaveLength(100)
  })
})

/** The repo files `file` imports by relative path, and theirs, for a script run under plain Node. */
function localImports(file: string, seen = new Set<string>()): Set<string> {
  for (const [, spec] of readFileSync(join(ROOT, file), "utf8").matchAll(
    /^(?:import|export)\b[^"']*?from\s+["'](\.{1,2}\/[^"']+)["']/gm,
  )) {
    const target = normalize(relative(ROOT, resolve(ROOT, dirname(file), spec!)))
    if (seen.has(target)) continue
    seen.add(target)
    localImports(target, seen)
  }
  return seen
}

interface Step {
  uses?: string
  run?: string
  with?: { "sparse-checkout"?: string }
}

describe("workflows that run a script from a sparse checkout", () => {
  const workflows = readdirSync(join(ROOT, ".github/workflows")).filter((f) => f.endsWith(".yml"))
  const cases = workflows.flatMap((workflow) => {
    const { jobs } = parse(readFileSync(join(ROOT, ".github/workflows", workflow), "utf8")) as {
      jobs: Record<string, { steps?: Step[] }>
    }
    return Object.entries(jobs).flatMap(([job, { steps = [] }]) => {
      const sparse = steps.find((step) => step.with?.["sparse-checkout"])?.with?.["sparse-checkout"]
      if (!sparse) return []
      const listed = sparse.split("\n").map((line) => line.trim())
      const scripts = steps.flatMap((step) =>
        [...(step.run ?? "").matchAll(/\bnode (scripts\/[\w-]+\.(?:ts|mjs))/g)].map(([, s]) => s!),
      )
      return scripts.map((script) => ({ name: `${workflow} ${job}: ${script}`, script, listed }))
    })
  })

  it("finds the scripts it checks", () => {
    expect(cases.map((c) => c.name)).toEqual(
      expect.arrayContaining([expect.stringContaining("docs-to-write.yml plan")]),
    )
  })

  it.each(cases)("$name lists every file the script imports", ({ script, listed }) => {
    const needed = [script, ...localImports(script)]
    expect(needed.filter((file) => !listed.includes(file))).toEqual([])
  })
})
