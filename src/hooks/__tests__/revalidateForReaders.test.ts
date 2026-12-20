import { existsSync } from "node:fs"
import { join } from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

const { revalidatePath, revalidateTag, purgeEdgeCache } = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  purgeEdgeCache: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag }))
vi.mock("../purgeEdgeCache", () => ({ purgeEdgeCache }))

const { LISTING_ROUTES, PAGE_LISTING_ROUTES, revalidateForReaders, revalidateNextPath } =
  await import("../revalidateForReaders")

const listings = LISTING_ROUTES.map((route) => [route, "page"])

const logger = { info: vi.fn() } as never

beforeEach(() => vi.clearAllMocks())

describe("revalidateForReaders", () => {
  it("revalidates each path and tag, and tells the purge exactly those", () => {
    revalidateForReaders(logger, "article a", {
      paths: ["/articles/a", null, "/volumes/1"],
      tags: ["articles-sitemap"],
      purgeOnly: ["/topics/t", undefined],
      shared: true,
    })

    // The listings are prerendered too, and too many to name: every page of each route.
    expect(revalidatePath.mock.calls).toEqual([["/articles/a"], ["/volumes/1"], ["/"], ...listings])
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("articles-sitemap", "max")
    expect(purgeEdgeCache).toHaveBeenCalledExactlyOnceWith(logger, "article a", {
      // The edge is purged by path and by `shared`, never by route.
      paths: ["/articles/a", "/volumes/1", "/", "/topics/t", undefined],
      shared: true,
      // The Worker revalidates the same paths and routes in its own Next cache.
      revalidated: {
        paths: ["/articles/a", "/volumes/1", "/", ...LISTING_ROUTES],
        tags: ["articles-sitemap"],
      },
    })
  })

  it("revalidates the prerendered home page once with the shared pages", () => {
    revalidateForReaders(logger, "page home", { paths: ["/"], shared: true })

    expect(revalidatePath.mock.calls).toEqual([["/"], ...listings])
  })

  it("revalidates every page of a route the save names", () => {
    revalidateForReaders(logger, "page volumes", {
      paths: ["/volumes"],
      routes: PAGE_LISTING_ROUTES,
    })

    expect(revalidatePath.mock.calls).toEqual([
      ["/volumes"],
      ...PAGE_LISTING_ROUTES.map((route) => [route, "page"]),
    ])
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, "page volumes", {
      paths: ["/volumes"],
      shared: false,
      revalidated: { paths: ["/volumes", ...PAGE_LISTING_ROUTES], tags: [] },
    })
  })

  it("names a route once when a shared save names it too", () => {
    revalidateForReaders(logger, "page volumes", {
      paths: ["/volumes"],
      routes: PAGE_LISTING_ROUTES,
      shared: true,
    })

    const routes = revalidatePath.mock.calls.filter(([, type]) => type === "page")
    expect(new Set(routes.map(([route]) => route)).size).toBe(routes.length)
  })

  it("leaves Next's cache alone when a shared save named no page readers see", () => {
    // Media nothing shows, saved by a job outside a request, where revalidatePath throws.
    revalidateForReaders(logger, "media 4", { shared: true })

    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("leaves the home page alone when the save shows on no shared page", () => {
    revalidateForReaders(logger, "page about", { paths: ["/about"] })

    expect(revalidatePath.mock.calls).toEqual([["/about"]])
  })

  it("never calls revalidatePath on a page it only purges", () => {
    revalidateForReaders(logger, "interactive a", {
      tags: ["interactive:1"],
      purgeOnly: ["/interactives/a"],
    })

    expect(revalidatePath).not.toHaveBeenCalled()
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, "interactive a", {
      paths: ["/interactives/a"],
      shared: false,
      revalidated: { paths: [], tags: ["interactive:1"] },
    })
  })
})

describe("LISTING_ROUTES", () => {
  // revalidatePath matches a route by its file's path, group and all, so a route that's
  // moved or misspelt would quietly stop being revalidated.
  it.each(LISTING_ROUTES)("%s is a page in src/app", (route) => {
    expect(existsSync(join(process.cwd(), "src/app", route, "page.tsx"))).toBe(true)
  })

  it("holds every listing's later pages", () => {
    const later = LISTING_ROUTES.filter((route) => route.endsWith("/page/[page]"))
    expect(later.map((route) => route.replace("/page/[page]", "")).sort()).toEqual(
      LISTING_ROUTES.filter((route) => !route.endsWith("/page/[page]")).sort(),
    )
  })
})

describe("revalidateNextPath", () => {
  it("revalidates a page by its path, and a route's every page by its pattern", () => {
    revalidateNextPath("/topics/economy")
    revalidateNextPath("/(frontend)/topics/[slug]")
    revalidateNextPath("/(frontend)/topics")

    expect(revalidatePath.mock.calls).toEqual([
      ["/topics/economy"],
      ["/(frontend)/topics/[slug]", "page"],
      ["/(frontend)/topics", "page"],
    ])
  })
})
