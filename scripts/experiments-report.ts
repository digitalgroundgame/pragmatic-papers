/**
 * Keeps one open GitHub issue, "Ready for stable", listing every beta switch and whether it
 * looks ready to graduate. Run weekly by .github/workflows/experiments-report.yml, through
 * actions/github-script, on a full clone with tags:
 *
 *   const { run } = await import(`${process.env.GITHUB_WORKSPACE}/scripts/experiments-report.ts`)
 *   await run({ github, env: process.env, log: core.info })
 *
 * A switch is either a Settings experiment (`experimentField` in
 * src/globals/SiteSettings/config.ts) or a plugin whose manifest has `beta`. Nothing is
 * declared for the report: it reads the source, works out when each switch landed from git
 * history, and checks
 *
 * - how many releases (`v*` tags) include it,
 * - whether staging and production have it on (Settings' public API for experiments, the
 *   site's `/next/plugin-switches` for plugins),
 * - its last feat or fix (not a sweep of more than SWEEP_FILES files) in the folders named
 *   after it (`src/plugins/<slug>` for a plugin),
 * - open pull requests that change those folders, and open issues of type Bug naming it.
 *
 * It's a candidate when it's been in MIN_RELEASES releases, is on in production, has no open
 * bug or pull request, and nothing changed it in QUIET_DAYS.
 *
 * `GITHUB_TOKEN=... node scripts/experiments-report.ts` prints the report locally (a dry run
 * unless DRY_RUN=false).
 *
 * Reads GITHUB_REPOSITORY, RUN_URL, and optionally PRODUCTION_URL, STAGING_URL (the sites,
 * pragmaticpapers.com and staging by default) and DRY_RUN.
 */
import type { Octokit } from "@octokit/rest"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { isMain } from "./is-main.ts"

export const ISSUE_TITLE = "Ready for stable: beta switches report"
export const MIN_RELEASES = 2
export const QUIET_DAYS = 14
const DAY = 86_400_000

const SETTINGS_FILE = "src/globals/SiteSettings/config.ts"
const PLUGINS_DIR = "src/plugins"

export interface Switch {
  kind: "experiment" | "plugin"
  /** The experiment's field name or the plugin's slug. */
  name: string
  label: string
  beta: boolean
  /** Folders whose history and open pull requests count as the switch's. */
  paths: string[]
}

export interface Landing {
  sha: string
  date: string
  subject: string
}

export interface IssueRef {
  number: number
  title: string
  url: string
}

export interface Facts {
  landing?: Landing
  releases: string[]
  staging?: boolean
  production?: boolean
  lastChange?: Landing
  openPulls: IssueRef[]
  openBugs: IssueRef[]
}

export interface Row {
  switch: Switch
  facts: Facts
  reasons: string[]
}

/** The experiments `experimentField` declares, in order. Retired and moved ones are skipped. */
export function parseExperiments(source: string): Omit<Switch, "paths">[] {
  const starts = [...source.matchAll(/^\s*experimentField\(\{/gm)].map((m) => m.index)
  return starts.flatMap((start, i) => {
    const block = source.slice(start, starts[i + 1] ?? source.length)
    const name = /\bname:\s*"([^"]+)"/.exec(block)?.[1]
    if (!name) return []
    const label = /\blabel:\s*"([^"]+)"/.exec(block)?.[1] ?? name
    return [{ kind: "experiment" as const, name, label, beta: /\bbeta:\s*\{/.test(block) }]
  })
}

/** A plugin's switch, when its manifest says it's still a beta. */
export function parsePlugin(source: string): Omit<Switch, "paths"> | undefined {
  if (!/\bbeta:\s*\{/.test(source)) return undefined
  const name = /\bslug:\s*"([^"]+)"/.exec(source)?.[1]
  if (!name) return undefined
  const label = /\bmanifest:\s*\{[\s\S]*?\bname:\s*"([^"]+)"/.exec(source)?.[1] ?? name
  return { kind: "plugin", name, label, beta: true }
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "")
const singular = (text: string) => text.replace(/s$/, "")

/** The top-most folders under src/ whose name is the experiment's, singular or plural. */
export function experimentPaths(name: string, files: string[]): string[] {
  const want = singular(squash(name))
  const dirs = new Set<string>()
  for (const file of files) {
    const parts = file.split("/").slice(0, -1)
    const at = parts.findIndex((part) => singular(squash(part)) === want)
    if (at >= 0) dirs.add(parts.slice(0, at + 1).join("/"))
  }
  return [...dirs].sort()
}

/** Whether an issue title names the switch, by its label or its name as words. */
export function namesSwitch(title: string, sw: Pick<Switch, "name" | "label">): boolean {
  const text = ` ${title.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `
  const words = (value: string) =>
    singular(
      value
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim(),
    )
  return [words(sw.label), words(sw.name)].some(
    (term) => text.includes(` ${term} `) || text.includes(` ${term}s `),
  )
}

const daysSince = (date: string, now: Date) => Math.floor((now.getTime() - Date.parse(date)) / DAY)

/** Why a switch isn't ready yet; empty when it's a candidate. */
export function reasonsNotReady(sw: Switch, facts: Facts, now: Date): string[] {
  const reasons: string[] = []
  if (facts.releases.length < MIN_RELEASES)
    reasons.push(
      facts.releases.length === 0
        ? "not released yet"
        : `in ${facts.releases.length} release, needs ${MIN_RELEASES}`,
    )
  if (facts.production !== true)
    reasons.push(facts.production === false ? "off in production" : "couldn't read production")
  if (facts.openBugs.length > 0)
    reasons.push(`${facts.openBugs.length} open bug${facts.openBugs.length > 1 ? "s" : ""}`)
  if (facts.openPulls.length > 0)
    reasons.push(
      `${facts.openPulls.length} open pull request${facts.openPulls.length > 1 ? "s" : ""}`,
    )
  const quiet = facts.lastChange ? daysSince(facts.lastChange.date, now) : Infinity
  if (quiet < QUIET_DAYS)
    reasons.push(quiet === 0 ? "changed today" : `changed ${quiet} day${quiet > 1 ? "s" : ""} ago`)
  return reasons
}

const prLink = (subject: string) => /\(#(\d+)\)\s*$/.exec(subject)?.[1]

function landedCell(landing: Landing | undefined, now: Date): string {
  if (!landing) return "unknown"
  const pr = prLink(landing.subject)
  return `${landing.date.slice(0, 10)}${pr ? ` (#${pr})` : ""}, ${daysSince(landing.date, now)}d ago`
}

const onCell = (value: boolean | undefined) => (value === undefined ? "n/a" : value ? "on" : "off")

const refs = (items: IssueRef[]) => (items.length ? items.map((i) => `#${i.number}`).join(" ") : "")

export function renderBody(rows: Row[], now: Date, runUrl: string): string {
  const candidates = rows.filter((row) => row.reasons.length === 0)
  const lines = [
    `Which beta switches look ready for stable, as of ${now.toISOString().slice(0, 10)}. Updated weekly by \`.github/workflows/experiments-report.yml\` ([last run](${runUrl})); edits to this description are overwritten.`,
    "",
    `A switch is a **candidate** when it's been in ${MIN_RELEASES}+ releases, is on in production, has no open bug or pull request, and nothing changed it in ${QUIET_DAYS} days.`,
    "",
    "## Candidates",
    "",
    ...(candidates.length
      ? candidates.map(
          (row) => `- **${row.switch.label}** (${row.switch.kind} \`${row.switch.name}\`)`,
        )
      : ["None this week."]),
    "",
    "## All switches",
    "",
    "| Switch | Kind | Flask | Landed | Releases | Staging | Prod | Last change | Open PRs | Open bugs | Not ready because |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows
      .map(({ switch: sw, facts, reasons }) =>
        [
          `**${sw.label}** \`${sw.name}\``,
          sw.kind,
          sw.beta ? "yes" : "no",
          landedCell(facts.landing, now),
          facts.releases.length ? `${facts.releases.length} (since ${facts.releases[0]})` : "0",
          onCell(facts.staging),
          onCell(facts.production),
          facts.lastChange ? `${daysSince(facts.lastChange.date, now)}d ago` : "",
          refs(facts.openPulls),
          refs(facts.openBugs),
          reasons.length ? reasons.join("; ") : "**candidate**",
        ].join(" | "),
      )
      .map((line) => `| ${line} |`),
    "",
    "n/a: the site couldn't be read, or doesn't have the switch yet.",
    "",
    "## Graduating one",
    "",
    "- **Experiment**: remove its gates (`isExperimentEnabled`), and turn its field into `retired()` so the previous deploy can still read the column; drop the column with a migration the release after.",
    "- **Plugin**: remove `beta` from its manifest, and its switch if it should always be on.",
  ]
  return `${lines.join("\n")}\n`
}

export interface Deps {
  github: Octokit
  log: (message: string) => void
  /** Runs git in the checkout and returns its output. */
  git: (args: string[]) => string
  /** A site's Settings experiments, or undefined when they can't be read. */
  readSwitches: (
    siteUrl: string,
    kind: Switch["kind"],
  ) => Promise<Record<string, unknown> | undefined>
  readFile: (path: string) => string
  listPluginDirs: () => string[]
  now: Date
}

export interface Config {
  repo: string
  runUrl: string
  productionUrl: string
  stagingUrl: string
  dryRun: boolean
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const repo = env.GITHUB_REPOSITORY
  if (!repo) throw new Error("GITHUB_REPOSITORY is not set")
  return {
    repo,
    runUrl: env.RUN_URL ?? "",
    productionUrl: env.PRODUCTION_URL || "https://pragmaticpapers.com",
    stagingUrl: env.STAGING_URL || "https://staging.pragmaticpapers.com",
    dryRun: env.DRY_RUN === "true",
  }
}

const parseLog = (out: string): Landing[] =>
  out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [sha = "", date = "", ...subject] = line.split("\t")
      return { sha, date, subject: subject.join("\t") }
    })

const FORMAT = "--format=%H%x09%cI%x09%s"

/** The first commit that brought the switch in: its Settings field, or its plugin folder. */
function findLanding(sw: Switch, git: Deps["git"]): Landing | undefined {
  const found = [
    ...parseLog(git(["log", "--reverse", FORMAT, `-Sname: "${sw.name}"`, "--", SETTINGS_FILE])),
    ...(sw.kind === "plugin"
      ? parseLog(git(["log", "--reverse", "--diff-filter=A", FORMAT, "--", `${sw.paths[0]}/`]))
      : []),
  ]
  return found.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0]
}

/** Most files a commit may change and still count as work on one feature, not a sweep. */
export const SWEEP_FILES = 30

/** Whether a commit subject is a `feat` or `fix`, which is what a switch's churn means. */
export const isFeatureWork = (subject: string): boolean =>
  /^(feat|fix)(\([^)]*\))?!?:/.test(subject)

/** The last feat or fix that changed the paths without being a repo-wide sweep. */
function findLastChange(paths: string[], git: Deps["git"]): Landing | undefined {
  const commits = parseLog(git(["log", "-50", FORMAT, "--", ...paths])).filter((commit) =>
    isFeatureWork(commit.subject),
  )
  return commits.find(
    (commit) =>
      git(["show", "--name-only", "--format=", commit.sha]).split("\n").filter(Boolean).length <=
      SWEEP_FILES,
  )
}

const semver = (tag: string) => tag.replace(/^v/, "").split(".").map(Number)
const byVersion = (a: string, b: string) => {
  const [x, y] = [semver(a), semver(b)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

/** On, off, or undefined when the site couldn't be read or doesn't have the switch yet. */
function onIn(experiments: Record<string, unknown> | undefined, name: string) {
  const value = experiments?.[name]
  return typeof value === "boolean" ? value : undefined
}

/** Where a site answers each kind's switches, and the key they're under. */
const SWITCHES_PATH = {
  experiment: "/api/globals/site-settings?depth=0",
  plugin: "/next/plugin-switches",
} as const
const SWITCHES_KEY = { experiment: "experiments", plugin: "switches" } as const

export async function main(config: Config, deps: Deps): Promise<Row[]> {
  const { github, git, log, now } = deps
  const [owner = "", repo = ""] = config.repo.split("/")

  const files = git(["ls-files", "src"]).split("\n").filter(Boolean)
  const switches: Switch[] = [
    ...parseExperiments(deps.readFile(SETTINGS_FILE)).map((sw) => ({
      ...sw,
      paths: experimentPaths(sw.name, files),
    })),
    ...deps.listPluginDirs().flatMap((dir) => {
      let source: string
      try {
        source = deps.readFile(`${PLUGINS_DIR}/${dir}/index.ts`)
      } catch {
        return []
      }
      const sw = parsePlugin(source)
      return sw ? [{ ...sw, paths: [`${PLUGINS_DIR}/${dir}`] }] : []
    }),
  ]

  const sites = { staging: config.stagingUrl, production: config.productionUrl }
  const read = Object.fromEntries(
    await Promise.all(
      Object.entries(sites).flatMap(([site, url]) =>
        (["experiment", "plugin"] as const).map(async (kind) => {
          const answer = await deps.readSwitches(url, kind)
          if (!answer) log(`Couldn't read ${url}${SWITCHES_PATH[kind]}.`)
          return [`${site}:${kind}`, answer] as const
        }),
      ),
    ),
  )

  const pulls = await github.paginate(github.rest.pulls.list, {
    owner,
    repo,
    state: "open",
    per_page: 100,
  })
  const pullFiles = await Promise.all(
    pulls.map(async (pull) => ({
      ref: { number: pull.number, title: pull.title, url: pull.html_url },
      files: (
        await github.paginate(github.rest.pulls.listFiles, {
          owner,
          repo,
          pull_number: pull.number,
          per_page: 100,
        })
      ).map((file) => file.filename),
    })),
  )

  const issues = await github.paginate(github.rest.issues.listForRepo, {
    owner,
    repo,
    state: "open",
    per_page: 100,
  })
  const bugs = issues.filter(
    (issue) =>
      !issue.pull_request &&
      (issue as { type?: { name?: string } | null }).type?.name?.toLowerCase() === "bug",
  )

  const tags = git(["tag", "--list", "v*"]).split("\n").filter(Boolean)

  const rows = switches.map((sw): Row => {
    const landing = findLanding(sw, git)
    const releases = landing
      ? git(["tag", "--list", "v*", "--contains", landing.sha])
          .split("\n")
          .filter((tag) => tags.includes(tag))
          .sort(byVersion)
      : []
    const lastChange = sw.paths.length ? findLastChange(sw.paths, git) : undefined
    const inPaths = (file: string) => sw.paths.some((path) => file.startsWith(`${path}/`))
    const facts: Facts = {
      landing,
      releases,
      staging: onIn(read[`staging:${sw.kind}`], sw.name),
      production: onIn(read[`production:${sw.kind}`], sw.name),
      lastChange,
      openPulls: pullFiles.filter((p) => p.files.some(inPaths)).map((p) => p.ref),
      openBugs: bugs
        .filter((bug) => namesSwitch(bug.title, sw))
        .map((bug) => ({ number: bug.number, title: bug.title, url: bug.html_url })),
    }
    return { switch: sw, facts, reasons: reasonsNotReady(sw, facts, now) }
  })

  const body = renderBody(rows, now, config.runUrl)
  if (config.dryRun) {
    log(body)
    return rows
  }

  const existing = issues.find((issue) => !issue.pull_request && issue.title === ISSUE_TITLE)
  if (existing) {
    await github.rest.issues.update({ owner, repo, issue_number: existing.number, body })
    log(`Updated #${existing.number}.`)
  } else {
    const { data } = await github.rest.issues.create({ owner, repo, title: ISSUE_TITLE, body })
    log(`Opened #${data.number}.`)
  }
  return rows
}

async function readSwitches(
  siteUrl: string,
  kind: Switch["kind"],
): Promise<Record<string, unknown> | undefined> {
  try {
    const response = await fetch(`${siteUrl}${SWITCHES_PATH[kind]}`, {
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) return undefined
    const data = (await response.json()) as Record<string, Record<string, unknown> | undefined>
    return data[SWITCHES_KEY[kind]]
  } catch {
    return undefined
  }
}

/** The github-script entry point. */
export const run = ({
  github,
  env,
  log,
}: {
  github: Octokit
  env: Record<string, string | undefined>
  log: (message: string) => void
}): Promise<Row[]> => {
  const root = env.GITHUB_WORKSPACE ?? process.cwd()
  return main(readConfig(env), {
    github,
    log,
    now: new Date(),
    git: (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 }),
    readSwitches,
    readFile: (path) => readFileSync(join(root, path), "utf8"),
    listPluginDirs: () =>
      readdirSync(join(root, PLUGINS_DIR), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("__"))
        .map((entry) => entry.name),
  })
}

if (isMain(import.meta.url)) {
  const { Octokit } = await import("@octokit/rest")
  await run({
    github: new Octokit({ auth: process.env.GITHUB_TOKEN }),
    env: {
      GITHUB_REPOSITORY: "digitalgroundgame/pragmatic-papers",
      ...process.env,
      DRY_RUN: process.env.DRY_RUN ?? "true",
    },
    log: (message) => process.stdout.write(`${message}\n`),
  })
}
