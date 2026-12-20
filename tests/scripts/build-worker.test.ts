import { spawnSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { OG_FONTS } from "@/app/(frontend)/ogFonts"
import { ORIGIN_ROUTES } from "@/cloudflare/origin"

const ROOT = resolve(__dirname, "../..")
const SCRIPT = join(ROOT, "scripts/build-worker.mjs")

const CARD = "src/app/(frontend)/next/whip-counts/[slug]/image"

// Logs each call with the environment the build reads and whether the admin and card
// folders are there, then exits with $FAIL_ON's status when its arguments contain that word.
const FAKE_PNPM = `#!/bin/sh
admin=absent
[ -d "src/app/(payload)" ] && admin=present
card=absent
[ -d "${CARD}" ] && card=present
seed=absent
[ -d "src/app/(frontend)/next/seed" ] && seed=present
echo "$* | OPENNEXT_BUILD=$OPENNEXT_BUILD SKIP_BUILD_TYPE_CHECK=$SKIP_BUILD_TYPE_CHECK admin=$admin card=$card seed=$seed" >> calls.log
case "$*" in *opennextjs-cloudflare*) mkdir -p .open-next/assets ;; esac
if [ -n "$FAIL_ON" ]; then case "$*" in *"$FAIL_ON"*) exit 1 ;; esac; fi
exit 0
`

let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "build-worker-"))
  mkdirSync(join(dir, "bin"))
  writeFileSync(join(dir, "bin/pnpm"), FAKE_PNPM)
  chmodSync(join(dir, "bin/pnpm"), 0o755)
  mkdirSync(join(dir, "src/app/(payload)/admin"), { recursive: true })
  writeFileSync(join(dir, "src/app/(payload)/admin/page.tsx"), "")
  mkdirSync(join(dir, CARD), { recursive: true })
  writeFileSync(join(dir, CARD, "route.tsx"), "")
  for (const route of ORIGIN_ROUTES) {
    mkdirSync(join(dir, "src/app/(frontend)", route), { recursive: true })
    writeFileSync(join(dir, "src/app/(frontend)", route, "route.ts"), "")
  }
  mkdirSync(join(dir, "src/cloudflare"), { recursive: true })
  writeFileSync(join(dir, "src/cloudflare/_headers"), "/_next/static/*\n")
  for (const font of OG_FONTS) {
    mkdirSync(join(dir, font.file, ".."), { recursive: true })
    writeFileSync(join(dir, font.file), font.asset)
  }
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function build(env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [SCRIPT], {
    cwd: dir,
    encoding: "utf-8",
    env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, ...env },
  })
  const log = join(dir, "calls.log")
  return {
    status: result.status,
    calls: existsSync(log) ? readFileSync(log, "utf-8").trim().split("\n") : [],
    adminBack: existsSync(join(dir, "src/app/(payload)/admin/page.tsx")),
    cardBack: existsSync(join(dir, CARD, "route.tsx")),
    routesBack: ORIGIN_ROUTES.every((route) =>
      existsSync(join(dir, "src/app/(frontend)", route, "route.ts")),
    ),
  }
}

describe("build-worker.mjs", () => {
  it("builds with webpack, without the admin or the next/og card, skipping Next's type check", () => {
    const result = build()
    expect(result.status).toBe(0)
    expect(result.calls).toEqual([
      "exec next build --webpack | OPENNEXT_BUILD=true SKIP_BUILD_TYPE_CHECK=true admin=absent card=absent seed=absent",
      "exec opennextjs-cloudflare build --skipNextBuild | OPENNEXT_BUILD=true SKIP_BUILD_TYPE_CHECK= admin=absent card=absent seed=absent",
    ])
    expect(result.adminBack).toBe(true)
    expect(result.cardBack).toBe(true)
    expect(result.routesBack).toBe(true)
    expect(readFileSync(join(dir, ".open-next/assets/_headers"), "utf-8")).toBe("/_next/static/*\n")
    // The link preview card's fonts, which the Worker fetches from its static assets.
    for (const font of OG_FONTS) {
      expect(readFileSync(join(dir, ".open-next/assets", font.asset), "utf-8")).toBe(font.asset)
    }
  })

  it("puts the folders back when the build fails", () => {
    const result = build({ FAIL_ON: "next build" })
    expect(result.status).not.toBe(0)
    expect(result.calls).toHaveLength(1)
    expect(result.adminBack).toBe(true)
    expect(result.cardBack).toBe(true)
  })

  it("leaves out the real routes the Worker sends to Coolify", () => {
    expect(existsSync(join(ROOT, CARD, "route.tsx"))).toBe(true)
    for (const route of ORIGIN_ROUTES) {
      expect(existsSync(join(ROOT, "src/app/(frontend)", route, "route.ts")), route).toBe(true)
    }
    expect(readFileSync(SCRIPT, "utf-8")).toContain(`"${CARD}"`)
  })

  it("leaves out every route that draws with next/og", () => {
    const listed = /const COOLIFY_ONLY = \[([\s\S]*?)\]\n/.exec(readFileSync(SCRIPT, "utf-8"))?.[1]
    const folders = [...(listed ?? "").matchAll(/"([^"]+)"/g)].map(([, folder]) => folder)
    const ogFiles = readdirSync(join(ROOT, "src/app"), { recursive: true, encoding: "utf-8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => `src/app/${file}`)
      .filter((file) => /from "next\/og"/.test(readFileSync(join(ROOT, file), "utf-8")))
    expect(ogFiles).not.toHaveLength(0)
    for (const file of ogFiles) {
      expect(
        folders.some((folder) => file.startsWith(`${folder}/`)),
        file,
      ).toBe(true)
    }
  })
})

describe("worker-build.yml", () => {
  const workflow = readFileSync(join(ROOT, ".github/workflows/worker-build.yml"), "utf-8")
  const workerPaths =
    /WORKER_PATHS: >-\n((?: {4}\S+\n)+)/.exec(workflow)?.[1]?.split(/\s+/).filter(Boolean) ?? []

  it.each([
    "package.json",
    "pnpm-lock.yaml",
    "next.config.ts",
    "open-next.config.ts",
    "wrangler.jsonc",
    "scripts/build-worker.mjs",
    "src/cloudflare",
    "src/app/(frontend)/ogFonts.ts",
  ])("builds when a change touches %s", (path) => {
    expect(workerPaths).toContain(path)
  })

  it("lists only paths that exist, so a rename can't quietly turn the build off", () => {
    for (const path of workerPaths) {
      expect(existsSync(join(ROOT, path)), path).toBe(true)
    }
  })

  it("runs on every PR and in the merge queue, skipping the build when nothing it needs changed", () => {
    expect(workflow).toMatch(/^on:\n {2}pull_request:\n {2}merge_group:\n/m)
    // A `paths` filter would stop the workflow reporting at all, which a required check
    // waits on forever.
    expect(workflow).not.toMatch(/^ {4}paths:/m)
    expect(workflow).toContain("github.event.merge_group.base_sha")
    expect(workflow).toContain("needs.changes.outputs.worker == 'true'")
  })

  it("builds the Worker the way worker.yml does, and deploys nothing", () => {
    expect(workflow).toContain("run: pnpm build:worker")
    expect(workflow).toContain("run: rm -f .env")
    expect(workflow).not.toMatch(
      /CLOUDFLARE_API_TOKEN|opennextjs-cloudflare deploy|wrangler deploy(?! --dry-run)/,
    )
  })
})
