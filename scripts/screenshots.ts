/**
 * Screenshots pages of a running site in light and dark, on desktop and phone, and writes
 * the PNGs plus a Markdown table of them (`comment.md`) to `screenshots/`.
 * .github/workflows/screenshots.yml runs it against a PR's preview for the pages its
 * description names on a `Screenshots: / /articles/some-slug` line, and
 * scripts/screenshots-pr.ts posts the table on the PR.
 *
 *   pnpm screenshots <base URL> [path ...]
 *
 * The base URL defaults to http://localhost:8000 and the paths to `/`. A page is cut off
 * at MAX_HEIGHT, so a long one stays under GitHub's 10 MB limit for an attached image.
 * Set CHROMIUM_PATH to use a Chromium you already have (a cloud session's
 * /opt/pw-browsers/chromium, say) instead of the one `playwright install` downloads.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

export const OUT_DIR = "screenshots"

/** CSS pixels: the longest a screenshot gets before it's cut off. */
export const MAX_HEIGHT = 4000

export const VIEWPORTS = [
  { name: "Desktop", width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false },
  { name: "Phone", width: 390, height: 844, deviceScaleFactor: 2, isMobile: true },
] as const

export const THEMES = ["light", "dark"] as const

export type Theme = (typeof THEMES)[number]

/** A file-name-safe form of a path or label; `/` is "home". */
export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "home"
  )
}

export function imageFile(path: string, viewport: string, theme: Theme): string {
  return `${OUT_DIR}/${slug(path)}-${slug(viewport)}-${theme}.png`
}

/** Markdown image links can't hold a raw `|` inside a table cell. */
const cellText = (text: string) => text.replaceAll("|", "\\|")

/**
 * One table per page, a row per viewport and a column per theme. Each image links to its
 * file under `screenshots/`, which the post step swaps for the uploaded image's URL.
 */
export function table(paths: string[]): string {
  const lines: string[] = []
  for (const path of paths) {
    lines.push(`### \`${cellText(path)}\``, "", "| | Light | Dark |", "| --- | --- | --- |")
    for (const { name } of VIEWPORTS) {
      const cells = THEMES.map(
        (theme) => `![${cellText(path)}, ${name}, ${theme}](${imageFile(path, name, theme)})`,
      )
      lines.push(`| ${name} | ${cells.join(" | ")} |`)
    }
    lines.push("")
  }
  return lines.join("\n")
}

/** The part of Playwright's Browser that capture uses, so a test can hand in a fake. */
export interface Browser {
  newContext: (options: {
    viewport: { width: number; height: number }
    deviceScaleFactor: number
    isMobile: boolean
    hasTouch: boolean
    colorScheme: Theme
  }) => Promise<{
    newPage: () => Promise<Page>
    close: () => Promise<void>
  }>
  close: () => Promise<void>
}

export interface Page {
  goto: (
    url: string,
    options: { waitUntil: "load" },
  ) => Promise<{ ok: () => boolean; status: () => number } | null>
  waitForLoadState: (state: "networkidle", options: { timeout: number }) => Promise<void>
  evaluate: <T>(fn: () => T | Promise<T>) => Promise<T>
  screenshot: (options: {
    path: string
    fullPage: boolean
    clip: { x: number; y: number; width: number; height: number }
  }) => Promise<unknown>
}

export interface CaptureOptions {
  launch?: () => Promise<Browser>
  /** Where the files go; the table still links them as `screenshots/<file>`. */
  outDir?: string
  log?: (message: string) => void
}

/** Playwright's Chromium, loaded only when a run needs it, so the tests don't load it. */
async function launchChromium(): Promise<Browser> {
  const { chromium } = await import("@playwright/test")
  return chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
}

export async function capture(
  baseUrl: string,
  requested: string[],
  {
    launch = launchChromium,
    outDir = OUT_DIR,
    log = (message) => process.stdout.write(`${message}\n`),
  }: CaptureOptions = {},
): Promise<void> {
  const paths = [...new Set(requested.length ? requested : ["/"])]
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })

  const browser = await launch()
  try {
    for (const path of paths) {
      for (const { name, width, height, deviceScaleFactor, isMobile } of VIEWPORTS) {
        for (const theme of THEMES) {
          // The site follows the system theme until a reader picks one, so the emulated
          // colour scheme is enough.
          const context = await browser.newContext({
            viewport: { width, height },
            deviceScaleFactor,
            isMobile,
            hasTouch: isMobile,
            colorScheme: theme,
          })
          try {
            const page = await context.newPage()
            const response = await page.goto(new URL(path, baseUrl).href, { waitUntil: "load" })
            if (!response?.ok()) throw new Error(`${path} answered ${response?.status()}`)
            // The ticker and analytics keep a connection or two busy, so a page may never
            // go fully idle; give it a moment, then take what's there.
            await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined)
            await page.evaluate(() => document.fonts.ready)
            const full = await page.evaluate(() => document.documentElement.scrollHeight)
            const file = imageFile(path, name, theme)
            await page.screenshot({
              path: join(outDir, file.slice(OUT_DIR.length + 1)),
              fullPage: true,
              clip: { x: 0, y: 0, width, height: Math.min(full, MAX_HEIGHT) },
            })
            log(`Wrote ${file}`)
          } finally {
            await context.close()
          }
        }
      }
    }
  } finally {
    await browser.close()
  }
  writeFileSync(join(outDir, "comment.md"), table(paths))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [baseUrl = "http://localhost:8000", ...paths] = process.argv.slice(2)
  await capture(baseUrl, paths)
}
