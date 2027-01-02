import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { beforeEach, describe, expect, it, vi } from "vitest"

const { find } = vi.hoisted(() => ({ find: vi.fn() }))

// The first test in this file pays for the page's whole import graph, which
// outlasts the default 5 s when the full suite is running beside it.
vi.setConfig({ testTimeout: 20_000 })

vi.mock("server-only", () => ({}))
vi.mock("@payload-config", () => ({ default: {} }))
vi.mock("payload", () => ({ getPayload: async () => ({ find }) }))
vi.mock("@/plugins/docs/queries", () => ({}))
vi.mock("@/data/payload", () => ({ getPayloadClient: async () => ({ find }) }))

const routes = {
  articles: () => import("../articles/[slug]/page"),
  volumes: () => import("../volumes/[slug]/page"),
  home: () => import("../page"),
  pages: () => import("../[slug]/page"),
  authors: () => import("../contributors/[slug]/page"),
  topics: () => import("../topics/[slug]/page"),
  authorsIndex: () => import("../contributors/page"),
  topicsIndex: () => import("../topics/page"),
  docs: () => import("../docs/[...path]/page"),
  docsHome: () => import("../docs/page"),
  whatsNew: () => import("../docs/whats-new/page"),
  interactives: () => import("../interactives/[slug]/page"),
}

const laterPages = {
  pages: () => import("../[slug]/page/[page]/page"),
  authors: () => import("../contributors/[slug]/page/[page]/page"),
  topics: () => import("../topics/[slug]/page/[page]/page"),
  authorsIndex: () => import("../contributors/page/[page]/page"),
  topicsIndex: () => import("../topics/page/[page]/page"),
}

const here = dirname(fileURLToPath(import.meta.url))
const sources = {
  pages: join(here, "../[slug]/page.tsx"),
  authors: join(here, "../contributors/[slug]/page.tsx"),
  topics: join(here, "../topics/[slug]/page.tsx"),
  authorsIndex: join(here, "../contributors/page.tsx"),
  topicsIndex: join(here, "../topics/page.tsx"),
}

beforeEach(() => {
  find.mockReset()
})

describe.each(["articles", "volumes"] as const)("/%s/[slug]", (route) => {
  it("is prerendered and revalidated, never forced per request", async () => {
    const page = await routes[route]()
    expect(page).not.toHaveProperty("dynamic")
    expect(page).toHaveProperty("revalidate", 3600)
    expect(page.generateStaticParams).toBeTypeOf("function")
  })

  it("prebuilds only published documents readers can see", async () => {
    find.mockResolvedValue({ docs: [{ slug: "first" }, { slug: "second" }] })
    const { generateStaticParams } = await routes[route]()

    await expect(generateStaticParams()).resolves.toEqual([{ slug: "first" }, { slug: "second" }])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: route, draft: false, overrideAccess: false }),
    )
  })

  it("builds against an empty database, leaving every slug to its first request", async () => {
    find.mockResolvedValue({ docs: [] })
    const { generateStaticParams } = await routes[route]()
    await expect(generateStaticParams()).resolves.toEqual([])
  })
})

describe("the home page", () => {
  it("is prerendered and revalidated, never forced per request", async () => {
    const page = await routes.home()
    expect(page).not.toHaveProperty("dynamic")
    expect(page).toHaveProperty("revalidate", 3600)
  })
})

// A listing's page number is in its path (`/topics/page/2`), never the query, so every page of
// it can be kept.
describe.each(["pages", "authors", "topics", "authorsIndex", "topicsIndex"] as const)(
  "the %s route",
  (route) => {
    it("is kept and revalidated, never forced per request, and reads no query", async () => {
      const page = await routes[route]()
      expect(page).not.toHaveProperty("dynamic")
      expect(page).toHaveProperty("revalidate", 3600)
      expect(readFileSync(sources[route], "utf8")).not.toContain("searchParams")
    })

    it("serves later pages with the same component, kept the same way", async () => {
      const [first, later] = await Promise.all([routes[route](), laterPages[route]()])
      expect(later.default).toBe(first.default)
      expect(later.generateMetadata).toBe(first.generateMetadata)
      expect(later).toHaveProperty("revalidate", 3600)
      expect(later).not.toHaveProperty("dynamic")
      // Nothing is prebuilt: each page is rendered on its first request.
      expect(later.generateStaticParams()).toEqual([])
    })
  },
)

describe.each(["pages", "authors", "topics"] as const)("the %s route", (route) => {
  it("prebuilds nothing, leaving every slug to its first request", async () => {
    const page = await routes[route]()
    expect(page.generateStaticParams()).toEqual([])
  })
})

describe.each(["docs", "docsHome", "whatsNew"] as const)("the %s route", (route) => {
  it("is kept and revalidated, never forced per request", async () => {
    const page = await routes[route]()
    expect(page).not.toHaveProperty("dynamic")
    expect(page).toHaveProperty("revalidate", 3600)
  })
})

describe("/docs/[...path]", () => {
  it("prebuilds no doc, since a deploy syncs them after its build", async () => {
    const page = await routes.docs()
    expect(page.generateStaticParams()).toEqual([])
  })
})

describe("/interactives/[slug]", () => {
  it("is rendered per request and prebuilds nothing", async () => {
    const page = await routes.interactives()
    expect(page).toHaveProperty("dynamic", "force-dynamic")
    expect(page).not.toHaveProperty("generateStaticParams")
  })
})
