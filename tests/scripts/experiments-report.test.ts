import { Octokit } from "@octokit/rest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  type Config,
  type Deps,
  type Facts,
  type Switch,
  experimentPaths,
  ISSUE_TITLE,
  isFeatureWork,
  main,
  namesSwitch,
  parseExperiments,
  parsePlugin,
  readConfig,
  reasonsNotReady,
  run,
} from "../../scripts/experiments-report"

const NOW = new Date("2026-12-18T00:00:00Z")
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()

const SETTINGS = `
fields: [
  retired({ name: "feed", defaultValue: false }),
  experimentField({
    name: "newsreel",
    label: "Newsreel",
    beta: { info: "Newsreel is in beta." },
    admin: { description: "A reel." },
  }),
  movedToPlugins({ name: "docs", label: "Help docs" }),
  experimentField({
    name: "tableOfContents",
    label: "Article table of contents",
    defaultValue: true,
  }),
]`

const PLUGIN = `
export const toursPlugin = registerPlugin({
  slug: "tours",
  manifest: {
    name: "Guided tours",
    source: "src/plugins/tours",
    beta: {},
    switch: { label: "Guided tours", defaultValue: false },
  },
})`

describe("parseExperiments", () => {
  it("lists experimentField entries with their labels and flasks, skipping retired and moved ones", () => {
    expect(parseExperiments(SETTINGS)).toEqual([
      { kind: "experiment", name: "newsreel", label: "Newsreel", beta: true },
      {
        kind: "experiment",
        name: "tableOfContents",
        label: "Article table of contents",
        beta: false,
      },
    ])
  })

  it("reads the real Settings global", () => {
    const source = readFileSync(
      resolve(__dirname, "../../src/globals/SiteSettings/config.ts"),
      "utf8",
    )
    const names = parseExperiments(source).map((e) => e.name)
    expect(names).toContain("tableOfContents")
    expect(names).not.toContain("feed")
    expect(names).not.toContain("sso")
  })
})

describe("parsePlugin", () => {
  it("reads a beta plugin's slug and manifest name", () => {
    expect(parsePlugin(PLUGIN)).toEqual({
      kind: "plugin",
      name: "tours",
      label: "Guided tours",
      beta: true,
    })
  })

  it("skips a plugin that isn't a beta", () => {
    expect(parsePlugin(PLUGIN.replace("beta: {},", ""))).toBeUndefined()
  })
})

describe("experimentPaths", () => {
  it("finds the top-most folders named after the experiment, singular or plural", () => {
    expect(
      experimentPaths("pageTransitions", [
        "src/components/PageTransition/index.tsx",
        "src/components/PageTransition/__tests__/a.test.ts",
        "src/plugins/interactives/load.ts",
      ]),
    ).toEqual(["src/components/PageTransition"])
    expect(
      experimentPaths("interactives", [
        "src/plugins/interactives/engine/a.ts",
        "src/app/(frontend)/interactives/[slug]/page.tsx",
        "src/plugins/interactives/collections/Interactives/index.ts",
        "src/blocks/InteractiveMap/index.ts",
      ]),
    ).toEqual([
      "src/app/(frontend)/interactives",
      "src/plugins/interactives/collections/Interactives",
      "src/plugins/interactives",
    ])
  })
})

describe("namesSwitch", () => {
  const toc = { name: "tableOfContents", label: "Article table of contents" }
  it("matches the label or the name as whole words", () => {
    expect(namesSwitch("Table of contents jumps on mobile", toc)).toBe(true)
    expect(namesSwitch("Newsreels stop playing", { name: "newsreel", label: "Newsreel" })).toBe(
      true,
    )
    expect(namesSwitch("Tables overflow", toc)).toBe(false)
    expect(namesSwitch("Newsreeling", { name: "newsreel", label: "Newsreel" })).toBe(false)
  })
})

describe("isFeatureWork", () => {
  it("counts feat and fix commits, with or without a scope or bang", () => {
    expect(isFeatureWork("feat: a")).toBe(true)
    expect(isFeatureWork("fix(toc)!: a")).toBe(true)
    expect(isFeatureWork("refactor: a")).toBe(false)
    expect(isFeatureWork("ci: run tests")).toBe(false)
  })
})

describe("reasonsNotReady", () => {
  const sw: Switch = { kind: "experiment", name: "x", label: "X", beta: true, paths: [] }
  const ready: Facts = {
    landing: { sha: "a", date: daysAgo(60), subject: "feat: x (#1)" },
    releases: ["v1.0.0", "v1.1.0"],
    production: true,
    staging: true,
    lastChange: { sha: "b", date: daysAgo(20), subject: "fix: x" },
    openPulls: [],
    openBugs: [],
  }

  it("calls a quiet switch in two releases, on in production, a candidate", () => {
    expect(reasonsNotReady(sw, ready, NOW)).toEqual([])
  })

  it("says what's missing", () => {
    expect(
      reasonsNotReady(
        sw,
        {
          ...ready,
          releases: ["v1.0.0"],
          production: false,
          lastChange: { sha: "b", date: daysAgo(1), subject: "fix: x" },
          openPulls: [{ number: 2, title: "p", url: "" }],
          openBugs: [
            { number: 3, title: "b", url: "" },
            { number: 4, title: "c", url: "" },
          ],
        },
        NOW,
      ),
    ).toEqual([
      "in 1 release, needs 2",
      "off in production",
      "2 open bugs",
      "1 open pull request",
      "changed 1 day ago",
    ])
    expect(reasonsNotReady(sw, { ...ready, releases: [] }, NOW)).toEqual(["not released yet"])
  })

  it("holds an experiment back when production's switch can't be read", () => {
    expect(reasonsNotReady(sw, { ...ready, production: undefined }, NOW)).toEqual([
      "couldn't read production",
    ])
  })

  it("holds a plugin back the same way", () => {
    expect(
      reasonsNotReady({ ...sw, kind: "plugin" }, { ...ready, production: false }, NOW),
    ).toEqual(["off in production"])
  })
})

describe("readConfig", () => {
  it("defaults the sites and requires the repository", () => {
    expect(readConfig({ GITHUB_REPOSITORY: "o/r" })).toEqual({
      repo: "o/r",
      runUrl: "",
      productionUrl: "https://pragmaticpapers.com",
      stagingUrl: "https://staging.pragmaticpapers.com",
      dryRun: false,
    })
    expect(() => readConfig({})).toThrow("GITHUB_REPOSITORY")
  })
})

const CONFIG: Config = {
  repo: "digitalgroundgame/pragmatic-papers",
  runUrl: "https://example.com/run",
  productionUrl: "https://prod",
  stagingUrl: "https://staging",
  dryRun: false,
}

/** A fake GitHub API; records every call. */
function fakeGithub(issues: { number: number; title: string; type?: { name: string } }[]) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = []
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(`https://api.github.com/repos/${CONFIG.repo}`, "")
    const method = init?.method ?? "GET"
    calls.push({
      method,
      path,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as Record<string, unknown> } : {}),
    })
    if (method !== "GET") return Response.json({ number: 99 })
    if (path.startsWith("/pulls/7/files"))
      return Response.json([{ filename: "src/plugins/tours/a.ts" }])
    if (path.startsWith("/pulls"))
      return Response.json([{ number: 7, title: "tours", html_url: "u" }])
    return Response.json(issues.map((i) => ({ html_url: `u${i.number}`, ...i })))
  }) as unknown as typeof globalThis.fetch
  return { calls, github: new Octokit({ request: { fetch } }) }
}

/** Git answers for a repo where newsreel landed 60 days ago and is in two releases. */
function fakeGit(args: string[]): string {
  const line = (sha: string, days: number, subject: string) =>
    `${sha}\t${daysAgo(days)}\t${subject}\n`
  if (args[0] === "ls-files")
    return "src/components/Newsreel/index.tsx\nsrc/plugins/tours/index.ts\n"
  if (args[0] === "tag" && args.includes("--contains")) return "v2.1.0\nv2.0.0\n"
  if (args[0] === "tag") return "v2.0.0\nv2.1.0\n"
  if (args[0] === "show") return "a\nb\n"
  if (args[0] === "log" && args.includes("--reverse"))
    return args.at(-1) === "src/plugins/tours/"
      ? line("t", 70, "feat: tours (#2)")
      : line("n", 60, "feat: newsreel (#1)")
  if (args[0] === "log") return line("c", 30, "fix: something (#3)")
  throw new Error(`unexpected git ${args.join(" ")}`)
}

function deps(github: Octokit, log = vi.fn()): Deps {
  return {
    github,
    log,
    git: fakeGit,
    now: NOW,
    readSwitches: async (url, kind) => {
      if (kind === "plugin") return url === CONFIG.productionUrl ? { tours: true } : undefined
      return url === CONFIG.productionUrl
        ? { newsreel: true }
        : { newsreel: true, tableOfContents: false }
    },
    readFile: (path) => {
      if (path.endsWith("SiteSettings/config.ts")) return SETTINGS
      if (path === "src/plugins/tours/index.ts") return PLUGIN
      throw new Error("ENOENT")
    },
    listPluginDirs: () => ["tours", "staffBadge"],
  }
}

describe("main", () => {
  it("opens the issue with a row per switch", async () => {
    const { calls, github } = fakeGithub([
      { number: 5, title: "Table of contents overlaps the hero", type: { name: "Bug" } },
      { number: 6, title: "Newsreel idea" },
    ])
    const rows = await main(CONFIG, deps(github))

    expect(rows.map((r) => [r.switch.name, r.reasons])).toEqual([
      ["newsreel", []],
      ["tableOfContents", ["couldn't read production", "1 open bug"]],
      ["tours", ["1 open pull request"]],
    ])
    const create = calls.find((c) => c.method === "POST")!
    expect(create.path).toBe("/issues")
    expect(create.body).toMatchObject({ title: ISSUE_TITLE })
    const body = String(create.body!.body)
    expect(body).toContain("- **Newsreel** (experiment `newsreel`)")
    expect(body).toContain("2026-10-19 (#1), 60d ago | 2 (since v2.0.0) | on | on | 30d ago")
    expect(body).toContain("| #5 | couldn't read production; 1 open bug |")
    expect(body).toContain("| n/a | on | 30d ago | #7 |")
  })

  it("updates the open issue rather than opening another", async () => {
    const { calls, github } = fakeGithub([{ number: 8, title: ISSUE_TITLE }])
    await main(CONFIG, deps(github))
    expect(calls.filter((c) => c.method !== "GET")).toMatchObject([
      { method: "PATCH", path: "/issues/8" },
    ])
  })

  it("logs a site it couldn't read", async () => {
    const { github } = fakeGithub([])
    const log = vi.fn()
    await main(CONFIG, { ...deps(github, log), readSwitches: async () => undefined })
    expect(log).toHaveBeenCalledWith(
      "Couldn't read https://prod/api/globals/site-settings?depth=0.",
    )
    expect(log).toHaveBeenCalledWith("Couldn't read https://staging/next/plugin-switches.")
  })

  it("only logs the report on a dry run", async () => {
    const { calls, github } = fakeGithub([])
    const log = vi.fn()
    await main({ ...CONFIG, dryRun: true }, deps(github, log))
    expect(calls.every((c) => c.method === "GET")).toBe(true)
    expect(log).toHaveBeenCalledWith(expect.stringContaining("## All switches"))
  })
})

describe("experiments-report.yml", () => {
  it("runs the script on a full clone with tags", () => {
    const workflow = readFileSync(
      resolve(__dirname, "../../.github/workflows/experiments-report.yml"),
      "utf8",
    )
    expect(workflow).toContain("fetch-depth: 0")
    expect(workflow).toContain("fetch-tags: true")
    expect(workflow).toContain("scripts/experiments-report.ts`)")
    expect(typeof run).toBe("function")
  })
})
