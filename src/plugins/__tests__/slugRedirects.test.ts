import type { Config, PayloadRequest, SanitizedCollectionConfig } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { redirectOldSlug, slugRedirects } from "../slugRedirects"

const payload = {
  find: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  logger: { info: vi.fn() },
}
const req = { payload, context: {} } as unknown as PayloadRequest

// Without drafts, `readersChange` compares `previousDoc` with `doc` and reads nothing.
const collection = (slug: string) => ({ slug }) as unknown as SanitizedCollectionConfig

type Copy = { id: number; slug: string; _status?: "draft" | "published" } | undefined

const save = (slug: string, previousDoc: Copy, doc: Copy) =>
  redirectOldSlug({
    collection: collection(slug),
    doc,
    previousDoc,
    req,
    operation: "update",
    context: {},
  } as never)

const to = (relationTo: string, value: number) => ({
  type: "reference",
  reference: { relationTo, value },
  url: null,
})

beforeEach(() => {
  vi.clearAllMocks()
  payload.find.mockResolvedValue({ docs: [] })
  payload.delete.mockResolvedValue({ docs: [] })
})

describe("redirectOldSlug", () => {
  it("redirects the old path to the document when its slug changes", async () => {
    await save("articles", { id: 4, slug: "old" }, { id: 4, slug: "new" })

    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { from: { equals: "/articles/new" } } }),
    )
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "redirects",
        data: { from: "/articles/old", to: to("articles", 4) },
      }),
    )
  })

  it("points hand-made redirects to the old path at the document", async () => {
    await save("volumes", { id: 9, slug: "999" }, { id: 9, slug: "27" })

    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { "to.type": { equals: "custom" }, "to.url": { equals: "/volumes/999" } },
        data: { to: to("volumes", 9) },
      }),
    )
  })

  it("repoints a redirect already at the old path rather than adding a second", async () => {
    payload.find.mockResolvedValue({ docs: [{ id: 12, from: "/old" }] })
    await save("pages", { id: 3, slug: "old" }, { id: 3, slug: "new" })

    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 12, data: { to: to("pages", 3) } }),
    )
  })

  it("clears the path a document moves back to, so its old redirect can't loop", async () => {
    await save("topics", { id: 2, slug: "b" }, { id: 2, slug: "a" })

    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { from: { equals: "/topics/a" } } }),
    )
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { from: "/topics/b", to: to("topics", 2) } }),
    )
  })

  it("logs each redirect it removes, with where it pointed", async () => {
    payload.delete.mockResolvedValue({
      docs: [
        { id: 7, from: "/topics/health", to: { type: "custom", url: "https://example.com" } },
        {
          id: 8,
          from: "/topics/health",
          to: { type: "reference", reference: { relationTo: "topics", value: 3 } },
        },
      ],
    })
    await save("topics", undefined, { id: 2, slug: "health" })

    const logged = payload.logger.info.mock.calls.map(([line]) => line)
    expect(logged).toEqual([
      expect.stringContaining("/topics/health (to https://example.com)"),
      expect.stringContaining("/topics/health (to topics 3)"),
    ])
  })

  it("clears the path of a document published for the first time, and adds nothing", async () => {
    await save("articles", undefined, { id: 5, slug: "fresh" })

    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { from: { equals: "/articles/fresh" } } }),
    )
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.update).not.toHaveBeenCalled()
  })

  it("does nothing when the slug stays the same", async () => {
    await save("articles", { id: 4, slug: "same" }, { id: 4, slug: "same" })
    expect(payload.delete).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("does nothing for a copy readers can't see", async () => {
    await save(
      "articles",
      { id: 4, slug: "old", _status: "draft" },
      { id: 4, slug: "new", _status: "draft" },
    )
    expect(payload.delete).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("skips draft saves on a collection with drafts without reading anything", async () => {
    await redirectOldSlug({
      collection: { slug: "articles", versions: { drafts: {} } },
      doc: { id: 4, slug: "new", _status: "draft" },
      previousDoc: { id: 4, slug: "old", _status: "published" },
      req,
      operation: "update",
      context: {},
    } as never)
    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.delete).not.toHaveBeenCalled()
  })

  it("never redirects the site root when the home page is renamed", async () => {
    await save("pages", { id: 1, slug: "home" }, { id: 1, slug: "start" })

    expect(payload.delete).toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.update).not.toHaveBeenCalled()
  })
})

describe("slugRedirects", () => {
  it("adds the hook after the named collections' own, and leaves the rest alone", async () => {
    const own = vi.fn()
    const config = await slugRedirects(["articles"])({
      collections: [
        { slug: "articles", fields: [], hooks: { afterChange: [own] } },
        { slug: "media", fields: [] },
      ],
    } as unknown as Config)

    expect(config.collections?.[0]?.hooks?.afterChange).toEqual([own, redirectOldSlug])
    expect(config.collections?.[1]?.hooks).toBeUndefined()
  })
})
