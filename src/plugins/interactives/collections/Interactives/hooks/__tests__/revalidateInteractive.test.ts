import { beforeEach, describe, expect, it, vi } from "vitest"
import { draftsCollection, readersRow } from "@/utilities/__tests__/readersCopyHelpers"

const { revalidateTag, purgeEdgeCache } = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  purgeEdgeCache: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidateTag }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache }))

import { revalidateForReaders } from "@/hooks/revalidateForReaders"

import * as hooks from "../revalidateInteractive"

const revalidateInteractive = hooks.revalidateInteractive(revalidateForReaders)
const revalidateInteractiveDelete = hooks.revalidateInteractiveDelete(revalidateForReaders)

interface Doc {
  id: number
  slug?: string | null
  _status?: "draft" | "published" | null
}

const req = (disableRevalidate = false) => ({
  payload: { logger: { info: vi.fn() }, findByID: readersRow() },
  context: { disableRevalidate },
})

const change = (doc: Doc, previousDoc?: Doc, disableRevalidate = false) =>
  ({
    collection: draftsCollection("interactives"),
    doc,
    previousDoc,
    req: req(disableRevalidate),
  }) as never

const PAGE_TAGS = [
  ["interactive:1", "max"],
  ["interactives-sitemap", "max"],
]

beforeEach(() => {
  revalidateTag.mockClear()
  purgeEdgeCache.mockClear()
})

describe("revalidateInteractive", () => {
  it("drops the interactive's data and the sitemap when a version is published", async () => {
    const doc = { id: 1, slug: "courts", _status: "published" as const }
    expect(await revalidateInteractive(change(doc))).toBe(doc)
    expect(revalidateTag.mock.calls).toEqual(PAGE_TAGS)
    expect(purgeEdgeCache).toHaveBeenCalledWith(expect.anything(), "interactive courts", {
      paths: ["/interactives/courts", "/interactives/sitemap.xml"],
      shared: false,
      revalidated: { paths: [], tags: ["interactive:1", "interactives-sitemap"] },
    })
  })

  it("leaves every cache alone for a draft of something never published", async () => {
    const doc = { id: 1, slug: "courts", _status: "draft" as const }
    await revalidateInteractive(change(doc, { ...doc }))
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it("drops caches when a published interactive is unpublished", async () => {
    await revalidateInteractive(
      change(
        { id: 1, slug: "courts", _status: "draft" },
        { id: 1, slug: "courts", _status: "published" },
      ),
    )
    expect(revalidateTag.mock.calls).toEqual(PAGE_TAGS)
  })

  it("drops caches once per transition when a published slug moves", async () => {
    await revalidateInteractive(
      change(
        { id: 1, slug: "federal-courts", _status: "published" },
        { id: 1, slug: "courts", _status: "published" },
      ),
    )
    expect(revalidateTag.mock.calls).toEqual([...PAGE_TAGS, ...PAGE_TAGS])
  })

  it("does nothing when the caller disabled revalidation", async () => {
    const doc = { id: 1, slug: "courts", _status: "published" as const }
    expect(await revalidateInteractive(change(doc, undefined, true))).toBe(doc)
    expect(revalidateTag).not.toHaveBeenCalled()
  })
})

describe("revalidateInteractiveDelete", () => {
  it("drops the interactive's data and the sitemap", () => {
    const doc = { id: 1, slug: "courts" }
    expect(revalidateInteractiveDelete({ doc, req: req() } as never)).toBe(doc)
    expect(revalidateTag.mock.calls).toEqual(PAGE_TAGS)
  })

  it("does nothing when the caller disabled revalidation", () => {
    revalidateInteractiveDelete({ doc: { id: 1, slug: "courts" }, req: req(true) } as never)
    expect(revalidateTag).not.toHaveBeenCalled()
  })
})
