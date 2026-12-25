import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const find = vi.fn()

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof React>("react")
  // React's `cache` memoizes per request; identity-based memoization isn't the
  // behavior under test here, so unwrap it.
  return { ...actual, cache: <T>(fn: T): T => fn }
})

const draftMode = vi.fn(async () => ({ isEnabled: false }))

vi.mock("next/headers", () => ({ draftMode: () => draftMode() }))

vi.mock("@/data/payload", () => ({
  getPayloadClient: vi.fn(async () => ({ find })),
}))

const { queryPolicyPages, querySitePage, queryUserBySlug, queryVolumesForArticles } =
  await import("../queries")

describe("queryUserBySlug", () => {
  beforeEach(() => {
    find.mockReset()
    find.mockResolvedValue({ docs: [{ id: 1, name: "Ada" }] })
    draftMode.mockResolvedValue({ isEnabled: false })
  })

  it("enforces access control outside draft mode so readUsers filters the results", async () => {
    const user = await queryUserBySlug("ada")

    expect(find.mock.calls[0]?.[0]).toMatchObject({
      collection: "users",
      overrideAccess: false,
      where: { slug: { equals: "ada" } },
    })
    expect(user).toEqual({ id: 1, name: "Ada" })
  })

  it("bypasses access control in draft mode so previews resolve unpublished authors", async () => {
    draftMode.mockResolvedValue({ isEnabled: true })

    await queryUserBySlug("ada")

    expect(find.mock.calls[0]?.[0]).toMatchObject({ draft: true, overrideAccess: true })
  })

  it("returns null when no user matches", async () => {
    find.mockResolvedValue({ docs: [] })

    expect(await queryUserBySlug("nobody")).toBeNull()
  })
})

describe("queryPolicyPages", () => {
  it("lists published policies only, privacy first, whatever order they come in", async () => {
    find.mockReset()
    find.mockResolvedValue({
      docs: [
        { title: "Terms", slug: "terms-of-use" },
        { title: "Privacy", slug: "privacy-policy" },
      ],
    })

    await expect(queryPolicyPages()).resolves.toEqual([
      { title: "Privacy", slug: "privacy-policy" },
      { title: "Terms", slug: "terms-of-use" },
    ])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "pages", draft: false, overrideAccess: false }),
    )
  })
})

describe("queryVolumesForArticles", () => {
  beforeEach(() => {
    find.mockReset()
    find.mockResolvedValue({ docs: [{ id: 1, title: "Volume I" }] })
  })

  it("resolves the volumes containing the given articles in a single query", async () => {
    const volumes = await queryVolumesForArticles([3, 1, 2])

    expect(find).toHaveBeenCalledTimes(1)
    expect(find.mock.calls[0]?.[0]).toMatchObject({
      collection: "volumes",
      where: { articles: { in: [1, 2, 3] } },
      depth: 0,
      limit: 0,
    })
    expect(volumes).toEqual([{ id: 1, title: "Volume I" }])
  })

  it("de-duplicates article IDs", async () => {
    await queryVolumesForArticles([5, 5, 9, 5])

    expect(find.mock.calls[0]?.[0].where).toEqual({ articles: { in: [5, 9] } })
  })

  it("does not query when there are no article IDs", async () => {
    const volumes = await queryVolumesForArticles([])

    expect(find).not.toHaveBeenCalled()
    expect(volumes).toEqual([])
  })
})

describe("querySitePage", () => {
  beforeEach(() => {
    find.mockReset()
    draftMode.mockResolvedValue({ isEnabled: false })
  })

  it("reads the published page by its key, with access enforced", async () => {
    find.mockResolvedValue({ docs: [{ id: 3, key: "topics" }] })
    expect(await querySitePage("topics")).toEqual({ id: 3, key: "topics" })
    expect(find.mock.calls[0]?.[0]).toMatchObject({
      collection: "pages",
      draft: false,
      overrideAccess: false,
      limit: 1,
      where: { key: { equals: "topics" } },
    })
  })

  it("reads the latest draft in draft mode", async () => {
    draftMode.mockResolvedValue({ isEnabled: true })
    find.mockResolvedValue({ docs: [{ id: 4, key: "articles" }] })
    await querySitePage("articles")
    expect(find.mock.calls[0]?.[0]).toMatchObject({ draft: true, overrideAccess: true })
  })

  it("is null until the page exists", async () => {
    find.mockResolvedValue({ docs: [] })
    expect(await querySitePage("topics")).toBeNull()
  })
})
