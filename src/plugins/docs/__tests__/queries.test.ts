import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { find, draft, cached } = vi.hoisted(() => ({
  find: vi.fn(),
  draft: { isEnabled: false },
  cached: vi.fn(),
}))

vi.mock("@/data/payload", () => ({ getPayloadClient: async () => ({ find }) }))
vi.mock("next/headers", () => ({ draftMode: async () => draft }))
// Runs the query straight through, recording the key and tags it was cached under.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown, keys: string[], options: { tags: string[] }) => () => {
    cached(keys, options.tags)
    return fn()
  },
}))
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  cache: <T>(fn: T) => fn,
}))

import { queryDocBySlug, queryPublishedDocs } from "../queries"

const doc = { id: 1, slug: "unsplash-photos", title: "Unsplash photos" }

beforeEach(() => {
  vi.clearAllMocks()
  draft.isEnabled = false
  find.mockResolvedValue({ docs: [doc] })
})

// What the queries return, published or draft, runs against a real database in
// tests/integration/docsQueries.test.ts. This is how they're cached, which needs a Next request.
describe("caching", () => {
  it("caches the published docs under the docs tag, every one of them", async () => {
    await expect(queryPublishedDocs()).resolves.toEqual([doc])
    // Every doc: the tree, sidebar and sitemap are built from this list.
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ limit: 0 }))
    expect(cached).toHaveBeenCalledWith(["docs-published"], ["docs"])
  })

  it("caches a published doc by its slug", async () => {
    await expect(queryDocBySlug("unsplash-photos")).resolves.toEqual(doc)
    expect(cached).toHaveBeenCalledWith(["doc", "unsplash-photos"], ["docs"])
  })

  it("leaves a draft preview uncached", async () => {
    draft.isEnabled = true
    await queryDocBySlug("unsplash-photos")
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ draft: true }))
    expect(cached).not.toHaveBeenCalled()
  })
})
