import configPromise from "@payload-config"
import { revalidatePath } from "next/cache"
import type { Payload, SanitizedConfig } from "payload"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { seed } from "../index"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// The repo's help docs are synced for real; only the editor's Markdown conversion, which needs
// Payload's config, is left out.
vi.mock("@/plugins/docs/markdown", () => ({
  docsEditorConfig: () => ({}),
  markdownToContent: () => ({ root: { children: [] } }),
}))

// Collections and globals whose hooks call revalidatePath/revalidateTag. A
// write to one of these without `disableRevalidate` crashes `pnpm dev:db-seed`.
const REVALIDATING = new Set([
  "articles",
  "volumes",
  "pages",
  "users",
  "merch",
  "redirects",
  "header",
  "footer",
  "docs",
])

interface Write {
  op: "create" | "update" | "delete" | "updateGlobal"
  target: string
  context?: Record<string, unknown>
  data?: Record<string, unknown>
}

type Doc = Record<string, unknown> & { id: number }

// The switches the seed sets are read from the real config's experiments and plugins.
let config: SanitizedConfig
beforeAll(async () => {
  config = await configPromise
})

// An in-memory Payload that records every write and answers reads from what
// was written, enough for the whole seed to run without a database.
function createRecordingPayload() {
  const writes: Write[] = []
  const store = new Map<string, Doc[]>()
  let nextId = 1

  const docsIn = (collection: string) => store.get(collection) ?? []
  const matches = (doc: Doc, where?: Record<string, { equals?: unknown }>) =>
    Object.entries(where ?? {}).every(
      ([field, condition]) => condition?.equals === undefined || doc[field] === condition.equals,
    )

  const payload = {
    config,
    create: vi.fn(async ({ collection, data, context }) => {
      writes.push({ op: "create", target: collection, context, data })
      const doc = { ...data, id: nextId++ }
      store.set(collection, [...docsIn(collection), doc])
      return doc
    }),
    update: vi.fn(async ({ collection, id, data, context }) => {
      writes.push({ op: "update", target: collection, context, data })
      return { ...data, id }
    }),
    delete: vi.fn(async ({ collection, context }) => {
      writes.push({ op: "delete", target: collection, context })
      store.delete(collection)
      return { docs: [], errors: [] }
    }),
    updateGlobal: vi.fn(async ({ slug, data, context }) => {
      writes.push({ op: "updateGlobal", target: slug, context, data })
      return data
    }),
    find: vi.fn(async ({ collection, where }) => ({
      docs: docsIn(collection).filter((doc) => matches(doc, where)),
    })),
    findByID: vi.fn(async ({ collection, id }) => docsIn(collection).find((doc) => doc.id === id)),
    count: vi.fn(async ({ collection, where }) => ({
      totalDocs: docsIn(collection).filter((doc) => matches(doc, where)).length,
    })),
    findVersions: vi.fn(async () => ({ docs: [] })),
    jobs: { queue: vi.fn(async () => ({ id: nextId++ })) },
    db: { updateOne: vi.fn(async () => null) },
    kv: {
      get: vi.fn(async () => null),
      has: vi.fn(async () => false),
      set: vi.fn(async () => undefined),
      keys: vi.fn(async () => []),
      delete: vi.fn(async () => undefined),
    },
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  }

  return { payload: payload as unknown as Payload, writes }
}

describe("seed", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([0]), { status: 200 })),
    )
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("passes disableRevalidate to every write that reaches a revalidating hook", async () => {
    const { payload, writes } = createRecordingPayload()

    await seed(payload, undefined, { disableRevalidate: true })

    const unguarded = writes
      .filter((write) => REVALIDATING.has(write.target) && !write.context?.disableRevalidate)
      .map(({ op, target }) => `${op} ${target}`)
    expect(unguarded).toEqual([])
    expect(writes.some((write) => write.target === "articles")).toBe(true)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("still revalidates the authors pages when called without a context", async () => {
    const { payload } = createRecordingPayload()

    await seed(payload)

    expect(revalidatePath).toHaveBeenCalledWith("/contributors")
    expect(revalidatePath).toHaveBeenCalledWith("/(frontend)/contributors/[slug]", "page")
  })

  it("empties the recommendation rankings before deleting articles", async () => {
    const { payload, writes } = createRecordingPayload()

    await seed(payload, undefined, { disableRevalidate: true })

    const clearRankings = writes.findIndex(
      (write) =>
        write.op === "updateGlobal" &&
        write.target === "article-recommendations" &&
        Array.isArray(write.data?.rankings) &&
        write.data.rankings.length === 0,
    )
    const deleteArticles = writes.findIndex(
      (write) => write.op === "delete" && write.target === "articles",
    )
    expect(clearRankings).toBeGreaterThanOrEqual(0)
    expect(clearRankings).toBeLessThan(deleteArticles)
  })

  it("switches every experiment and beta plugin on", async () => {
    const { payload, writes } = createRecordingPayload()

    await seed(payload, undefined, { disableRevalidate: true })

    const siteSettings = writes.find(
      (write) => write.op === "updateGlobal" && write.target === "site-settings",
    )
    expect(siteSettings?.data).toEqual({
      experiments: {
        newsreel: true,
        cardDesigner: true,
        pageTransitions: true,
        staffDashboard: true,
        newsletterPopup: true,
        campaigns: true,
        suggestions: true,
        interactives: true,
        tableOfContents: true,
      },
    })
    expect(siteSettings?.context?.disableRevalidate).toBe(true)

    const plugins = writes.find(
      (write) => write.op === "updateGlobal" && write.target === "plugins",
    )
    expect(plugins?.data).toEqual({
      switches: {
        docs: true,
        notifications: true,
        tours: true,
        sso: true,
        comments: true,
        achievements: true,
        likes: true,
        invites: true,
      },
    })
  })

  it("turns beta switches off for the stable preset", async () => {
    const { payload, writes } = createRecordingPayload()

    await seed(payload, undefined, { disableRevalidate: true }, { preset: "stable" })

    const global = (slug: string) =>
      writes.find((write) => write.op === "updateGlobal" && write.target === slug)?.data
    expect(global("site-settings")).toEqual({
      experiments: {
        newsreel: false,
        cardDesigner: false,
        pageTransitions: true,
        staffDashboard: true,
        newsletterPopup: true,
        campaigns: true,
        suggestions: true,
        interactives: false,
        tableOfContents: true,
      },
    })
    expect(Object.values(global("plugins")?.switches as object)).not.toContain(true)
    expect(writes.some((write) => write.target === "articles" && write.op === "create")).toBe(true)
  })

  it("makes only what a deploy makes, plus the accounts, for the fresh preset", async () => {
    const { payload, writes } = createRecordingPayload()
    const onProgress = vi.fn()

    await seed(payload, onProgress, { disableRevalidate: true }, { preset: "fresh" })

    expect(onProgress.mock.calls.map(([name]) => name)).toEqual([
      "Clearing existing data...",
      "Creating users...",
      "Creating starter pages...",
      "Emptying menus...",
      "Setting switches...",
      "Creating achievements...",
      "Loading help docs...",
    ])
    const created = new Set(
      writes.filter((write) => write.op === "create").map((write) => write.target),
    )
    expect(created.has("articles")).toBe(false)
    expect(created.has("users")).toBe(true)
    const pages = writes.filter((write) => write.op === "create" && write.target === "pages")
    expect(pages.map((write) => write.data?._status)).not.toContain("published")
    const settings = writes.find(
      (write) => write.op === "updateGlobal" && write.target === "site-settings",
    )
    // Each at its default: the betas off, tableOfContents on as a new site has it.
    expect(settings?.data?.experiments).toMatchObject({ newsreel: false, interactives: false })
  })

  it("reports each step's progress", async () => {
    const { payload } = createRecordingPayload()
    const onProgress = vi.fn()

    await seed(payload, onProgress, { disableRevalidate: true })

    expect(onProgress).toHaveBeenCalledWith("Clearing existing data...", 1, 18)
    expect(onProgress).toHaveBeenLastCalledWith("Seeding article recommendations...", 18, 18)
  })

  it("names the step that failed", async () => {
    const { payload } = createRecordingPayload()
    vi.mocked(payload.updateGlobal).mockRejectedValueOnce(new Error("boom"))

    await expect(seed(payload, undefined, { disableRevalidate: true })).rejects.toThrow(
      'Seed step "Clearing existing data..." failed: boom',
    )
  })
})
