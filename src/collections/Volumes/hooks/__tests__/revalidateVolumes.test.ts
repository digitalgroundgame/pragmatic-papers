import type { Volume } from "@/payload-types"
import { afterEach, describe, expect, it, vi } from "vitest"
import { draftsCollection, readersRow } from "@/utilities/__tests__/readersCopyHelpers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const { revalidatePath, revalidateTag } = await import("next/cache")
// A volume shows on the listings, which are prerendered: every page of each is revalidated.
const { LISTING_ROUTES } = await import("@/hooks/revalidateForReaders")
const { revalidateArticle, revalidateDelete } = await import("../revalidateVolumes")

const payload = { logger: { info: vi.fn() }, findByID: readersRow() }

const doc = (slug: string, status: Volume["_status"]) =>
  ({ id: 1, slug, _status: status }) as Volume
const req = (context: Record<string, unknown> = {}) => ({ payload, context }) as never
const paths = () => vi.mocked(revalidatePath).mock.calls.map(([path]) => path)

afterEach(() => {
  vi.clearAllMocks()
})

describe("revalidateVolumes", () => {
  it("refreshes the volume and the volumes feed when published", async () => {
    await revalidateArticle({
      collection: draftsCollection("volumes"),
      doc: doc("1", "published"),
      previousDoc: doc("1", "draft"),
      req: req(),
    } as never)

    expect(paths()).toEqual(["/volumes/1", "/volumes/feed.xml", "/", ...LISTING_ROUTES])
    expect(revalidateTag).toHaveBeenCalledWith("volumes-sitemap", "max")
  })

  it("refreshes the old path and the feed when a published volume is unpublished", async () => {
    await revalidateArticle({
      collection: draftsCollection("volumes"),
      doc: doc("2", "draft"),
      previousDoc: doc("2", "published"),
      req: req(),
    } as never)

    expect(paths()).toEqual(["/volumes/2", "/volumes/feed.xml", "/", ...LISTING_ROUTES])
  })

  it("refreshes the volume and the feed when deleted", () => {
    revalidateDelete({ doc: doc("3", "published"), req: req() } as never)

    expect(paths()).toEqual(["/volumes/3", "/volumes/feed.xml", "/", ...LISTING_ROUTES])
  })

  it("does nothing when revalidation is disabled", async () => {
    await revalidateArticle({
      collection: draftsCollection("volumes"),
      doc: doc("4", "published"),
      previousDoc: doc("4", "draft"),
      req: req({ disableRevalidate: true }),
    } as never)

    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
