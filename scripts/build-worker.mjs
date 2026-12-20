#!/usr/bin/env node
/**
 * Builds the public site as a Cloudflare Worker with OpenNext (`pnpm build:worker`), into
 * `.open-next/`. See src/cloudflare/README.md.
 *
 * - Webpack, not Turbopack: Turbopack copies the Payload config's module graph into each
 *   route group's chunks (2.4x), which puts the Worker far over Cloudflare's 10 MiB limit.
 * - Without what only Coolify serves (`COOLIFY_ONLY`): the admin panel and Payload's
 *   REST/GraphQL routes, the `/next/` routes the Worker sends there (`ORIGIN_ROUTES`), and the
 *   routes that draw link preview cards with `next/og`, whose
 *   WebAssembly would add ~790 KiB gzipped to the Worker (`ORIGIN_PATTERNS` in
 *   src/cloudflare/origin.ts sends them to Coolify). The build moves each folder aside and
 *   puts it back afterwards. If a build is killed before it can, the next run puts them back
 *   first.
 * - `OPENNEXT_BUILD=true` turns on `withCloudflare` in next.config.ts.
 * - No type check (`SKIP_BUILD_TYPE_CHECK`): with those folders moved aside, tsc can't
 *   resolve the files that import from it, such as tests of its routes. CI's Static checks
 *   type-check the whole tree on every PR, as for the CI image's build.
 * - The static assets' headers (`src/cloudflare/_headers`) go into `.open-next/assets`.
 * - So do the TTFs link preview cards draw with (`OG_FONTS`, the site's list), which the
 *   Worker has no files to read them from.
 */
import { spawnSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, renameSync } from "node:fs"
import path from "node:path"

import { OG_FONTS } from "../src/app/(frontend)/ogFonts.ts"
import { ORIGIN_ROUTES } from "../src/cloudflare/origin.ts"

const COOLIFY_ONLY = [
  "src/app/(payload)",
  "src/app/(frontend)/next/whip-counts/[slug]/image",
  "src/app/(frontend)/next/interactives/[slug]/image",
  // The /next/ routes the Worker already sends to Coolify; the seed brings the whole seed and
  // `prompts`.
  ...ORIGIN_ROUTES.map((route) => `src/app/(frontend)${route}`),
]

// Inside the repo (gitignored), so each move is a rename on the same filesystem.
const moves = COOLIFY_ONLY.map((folder) => ({
  folder: path.resolve(folder),
  aside: path.resolve(".cache/worker-build", folder),
}))

const restore = () => {
  for (const { folder, aside } of moves) {
    if (existsSync(aside) && !existsSync(folder)) renameSync(aside, folder)
  }
}

const run = (command, args, env = {}) => {
  const { status, signal } = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, OPENNEXT_BUILD: "true", ...env },
  })
  if (status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${signal ?? status}`)
}

restore()
for (const { folder } of moves) {
  if (!existsSync(folder)) throw new Error(`${folder} is missing`)
}
for (const { folder, aside } of moves) {
  mkdirSync(path.dirname(aside), { recursive: true })
  renameSync(folder, aside)
}
// Ctrl-C reaches the build too; let it stop, then put the folder back below.
const outliveTheBuild = () => undefined
process.on("SIGINT", outliveTheBuild)
process.on("SIGTERM", outliveTheBuild)
try {
  run("pnpm", ["exec", "next", "build", "--webpack"], {
    // Webpack needs more than Node's default heap for this app.
    NODE_OPTIONS: "--no-deprecation --max-old-space-size=12288",
    SKIP_BUILD_TYPE_CHECK: "true",
  })
  run("pnpm", ["exec", "opennextjs-cloudflare", "build", "--skipNextBuild"])
  copyFileSync("src/cloudflare/_headers", ".open-next/assets/_headers")
  for (const font of OG_FONTS) {
    const dest = path.join(".open-next/assets", font.asset)
    mkdirSync(path.dirname(dest), { recursive: true })
    copyFileSync(font.file, dest)
  }
} finally {
  restore()
}
