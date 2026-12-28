import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import { publishedDocs } from "../publishedDocs"

describe("publishedDocs", () => {
  it("asks for published documents only, and leaves out one with no page", async () => {
    const find = vi.fn(async (_args: unknown) => ({
      docs: [
        { id: 1, title: "One", slug: "one", heroImage: { id: 9, url: "/one.webp" } },
        { id: 2, title: "Two", slug: "two", heroImage: 9 },
        { id: 3, title: "Three", slug: null },
      ],
    }))
    const docs = await publishedDocs({ find } as unknown as Payload, "articles", [1, 2, 3])
    expect([...docs]).toEqual([
      ["1", { title: "One", href: "/articles/one", image: { id: 9, url: "/one.webp" } }],
      ["2", { title: "Two", href: "/articles/two", image: null }],
    ])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [{ id: { in: [1, 2, 3] } }, { _status: { equals: "published" } }] },
      }),
    )
  })

  it("asks nothing for no documents", async () => {
    const find = vi.fn()
    expect((await publishedDocs({ find } as unknown as Payload, "articles", [])).size).toBe(0)
    expect(find).not.toHaveBeenCalled()
  })
})
