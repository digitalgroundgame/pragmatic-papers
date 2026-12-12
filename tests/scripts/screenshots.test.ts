import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  type Browser,
  capture,
  imageFile,
  MAX_HEIGHT,
  type Page,
  slug,
  table,
} from "../../scripts/screenshots"

describe("slug", () => {
  it.each([
    ["/", "home"],
    ["/articles/some-slug", "articles-some-slug"],
    ["/search?q=Senate Vote", "search-q-senate-vote"],
    ["Desktop", "desktop"],
  ])("%j is %j", (text, expected) => expect(slug(text)).toBe(expected))
})

describe("imageFile", () => {
  it("names a file per page, viewport and theme", () => {
    expect(imageFile("/topics", "Phone", "dark")).toBe("screenshots/topics-phone-dark.png")
  })
})

describe("table", () => {
  it("escapes a pipe so it can't split a cell", () => {
    expect(table(["/a|b"])).toContain("![/a\\|b, Desktop, light]")
  })
})

interface Shot {
  url: string
  colorScheme: string
  viewport: { width: number; height: number }
  deviceScaleFactor: number
  path: string
  clip: { height: number }
}

/** A fake Chromium that records each screenshot and how its page was set up. */
function fakeBrowser({
  scrollHeight = 2000,
  status = () => 200,
  idle = () => Promise.resolve(),
}: {
  scrollHeight?: number
  status?: (url: string) => number
  idle?: () => Promise<void>
} = {}) {
  const shots: Shot[] = []
  let openContexts = 0
  let closed = false
  const browser: Browser = {
    newContext: async (options) => {
      openContexts++
      let url = ""
      const page: Page = {
        goto: async (target) => {
          url = target
          const code = status(target)
          return { ok: () => code < 400, status: () => code }
        },
        waitForLoadState: idle,
        // capture asks for fonts.ready, then the page's height.
        evaluate: async <T>() => scrollHeight as T,
        screenshot: async ({ path, clip }) => {
          shots.push({
            url,
            colorScheme: options.colorScheme,
            viewport: options.viewport,
            deviceScaleFactor: options.deviceScaleFactor,
            path,
            clip,
          })
        },
      }
      return {
        newPage: async () => page,
        close: async () => {
          openContexts--
        },
      }
    },
    close: async () => {
      closed = true
    },
  }
  return {
    browser,
    shots,
    open: () => openContexts,
    closed: () => closed,
  }
}

describe("capture", () => {
  let dir: string
  const logs: string[] = []
  const log = (message: string) => logs.push(message)

  beforeEach(() => {
    dir = join(mkdtempSync(join(tmpdir(), "screenshots-")), "out")
    logs.length = 0
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it("shoots each page in light and dark, desktop and phone, and writes the table", async () => {
    const fake = fakeBrowser()
    await capture("https://pr-1.example.com", ["/", "/topics", "/"], {
      launch: async () => fake.browser,
      outDir: dir,
      log,
    })
    expect(fake.shots.map((s) => [s.url, s.viewport.width, s.colorScheme])).toEqual([
      ["https://pr-1.example.com/", 1280, "light"],
      ["https://pr-1.example.com/", 1280, "dark"],
      ["https://pr-1.example.com/", 390, "light"],
      ["https://pr-1.example.com/", 390, "dark"],
      ["https://pr-1.example.com/topics", 1280, "light"],
      ["https://pr-1.example.com/topics", 1280, "dark"],
      ["https://pr-1.example.com/topics", 390, "light"],
      ["https://pr-1.example.com/topics", 390, "dark"],
    ])
    expect(fake.shots[2]!.deviceScaleFactor).toBe(2)
    expect(fake.shots[0]!.path).toBe(join(dir, "home-desktop-light.png"))
    expect(fake.shots[0]!.clip.height).toBe(2000)
    expect(logs[0]).toBe("Wrote screenshots/home-desktop-light.png")
    expect(readFileSync(join(dir, "comment.md"), "utf8")).toBe(table(["/", "/topics"]))
    expect(fake.open()).toBe(0)
    expect(fake.closed()).toBe(true)
  })

  it("shoots the home page when given no paths", async () => {
    const fake = fakeBrowser()
    await capture("https://pr-1.example.com", [], {
      launch: async () => fake.browser,
      outDir: dir,
      log,
    })
    expect(new Set(fake.shots.map((s) => s.url))).toEqual(new Set(["https://pr-1.example.com/"]))
  })

  it("cuts a long page off at MAX_HEIGHT", async () => {
    const fake = fakeBrowser({ scrollHeight: MAX_HEIGHT * 3 })
    await capture("https://pr-1.example.com", ["/"], {
      launch: async () => fake.browser,
      outDir: dir,
      log,
    })
    expect(fake.shots.every((s) => s.clip.height === MAX_HEIGHT)).toBe(true)
  })

  it("takes the page as it is when it never goes idle", async () => {
    const fake = fakeBrowser({ idle: () => Promise.reject(new Error("Timeout 10000ms")) })
    await capture("https://pr-1.example.com", ["/"], {
      launch: async () => fake.browser,
      outDir: dir,
      log,
    })
    expect(fake.shots).toHaveLength(4)
  })

  it("fails on a page that doesn't answer 2xx, and closes the browser", async () => {
    const fake = fakeBrowser({ status: (url) => (url.endsWith("/missing") ? 404 : 200) })
    await expect(
      capture("https://pr-1.example.com", ["/", "/missing"], {
        launch: async () => fake.browser,
        outDir: dir,
        log,
      }),
    ).rejects.toThrow("/missing answered 404")
    expect(fake.shots).toHaveLength(4)
    expect(fake.open()).toBe(0)
    expect(fake.closed()).toBe(true)
    expect(existsSync(join(dir, "comment.md"))).toBe(false)
  })

  it("clears an earlier run's files", async () => {
    const first = fakeBrowser()
    await capture("https://pr-1.example.com", ["/old"], {
      launch: async () => first.browser,
      outDir: dir,
      log,
    })
    await capture("https://pr-1.example.com", ["/"], {
      launch: async () => fakeBrowser().browser,
      outDir: dir,
      log,
    })
    expect(readFileSync(join(dir, "comment.md"), "utf8")).not.toContain("/old")
  })
})
