import { beforeEach, describe, expect, it, vi } from "vitest"

import { draftsCollection, readersRow } from "@/utilities/__tests__/readersCopyHelpers"

const { revalidateTag, revalidatePath, purgeEdgeCache } = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  purgeEdgeCache: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidateTag, revalidatePath }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache }))

const { revalidateCampaigns, revalidateCampaignsDelete } =
  await import("../hooks/revalidateCampaigns")

const logger = { info: vi.fn(), warn: vi.fn() }
type Status = "draft" | "published"

const save = (
  status: Status,
  before: Status | undefined,
  { row = status, disableRevalidate = false }: { row?: Status; disableRevalidate?: boolean } = {},
) =>
  revalidateCampaigns({
    collection: draftsCollection("campaigns"),
    doc: { id: 1, _status: status },
    previousDoc: before && { id: 1, _status: before },
    req: {
      payload: { logger, findByID: readersRow({ _status: row }) },
      context: { disableRevalidate },
    },
  } as never)

beforeEach(() => {
  vi.clearAllMocks()
})

describe("revalidateCampaigns", () => {
  it.each<[string, Status, Status | undefined, string]>([
    ["published", "published", "draft", "campaign 1 published"],
    ["changed while it runs", "published", "published", "campaign 1 published"],
    ["unpublished", "draft", "published", "campaign 1 unpublished"],
  ])("clears every page when one is %s", async (_, status, before, reason) => {
    await save(status, before)
    expect(revalidateTag).toHaveBeenCalledWith("campaigns", "max")
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout")
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, reason)
  })

  it("leaves pages alone for a draft, a draft over a running one, and a seed", async () => {
    await save("draft", undefined)
    await save("draft", "published", { row: "published" })
    await save("published", "draft", { disableRevalidate: true })
    expect(purgeEdgeCache).not.toHaveBeenCalled()
  })

  const drag = (row: Status) =>
    revalidateCampaigns({
      collection: draftsCollection("campaigns"),
      doc: { id: 1, _status: "draft", _order: "a0" },
      previousDoc: { id: 1, _status: "draft", _order: "a2" },
      req: { payload: { logger, findByID: readersRow({ _status: row }) }, context: {} },
    } as never)

  it("clears every page when one is dragged, even with unpublished changes", async () => {
    await drag("published")
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, "campaign 1 moved")
  })

  it("leaves pages alone when one readers never had is dragged", async () => {
    await drag("draft")
    expect(purgeEdgeCache).not.toHaveBeenCalled()
  })

  it("still saves and purges the edge where Next can't revalidate", async () => {
    revalidateTag.mockImplementationOnce(() => {
      throw new Error("Invariant: static generation store missing")
    })
    await expect(save("draft", "published")).resolves.toMatchObject({ id: 1 })
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, "campaign 1 unpublished")
  })

  it("clears every page when a running one is deleted, and not for a draft", () => {
    const remove = (_status: Status) =>
      revalidateCampaignsDelete({
        doc: { id: 1, _status },
        req: { payload: { logger }, context: {} },
      } as never)
    remove("draft")
    expect(purgeEdgeCache).not.toHaveBeenCalled()
    remove("published")
    expect(purgeEdgeCache).toHaveBeenCalledWith(logger, "campaign 1 deleted")
  })
})
