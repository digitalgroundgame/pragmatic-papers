import { readFile } from "node:fs/promises"
import path from "node:path"

import type { Payload } from "payload"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { Doc } from "@/payload-types"
import { DOCS_DIR } from "@/plugins/docs/repoDocFiles"
import { docThumbnail } from "@/plugins/docs/thumbnail"

import { ARTICLE_CONTENT } from "./fixtures/content"
import { getPayload } from "./helpers/testUsers"

// The /docs pages' reads, against the real database: what a reader sees, and what a draft
// preview sees. Next's cache needs a request, so it runs each query straight through.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))
const draft = vi.hoisted(() => ({ isEnabled: false }))
vi.mock("next/headers", () => ({ draftMode: async () => draft }))

const { queryDocBySlug, queryPublishedDocs } = await import("@/plugins/docs/queries")

let payload: Payload
const run = Math.random().toString(36).slice(2, 8)

async function createDoc(
  name: string,
  { publishedAt, status = "published" }: { publishedAt: string; status?: "draft" | "published" },
): Promise<Doc> {
  return payload.create({
    collection: "docs",
    overrideAccess: true,
    context: { disableRevalidate: true },
    draft: status === "draft",
    data: {
      title: `${name} doc`,
      slug: `${name}-${run}`,
      summary: `What ${name} is about`,
      content: ARTICLE_CONTENT,
      publishedAt,
      _status: status,
    } as unknown as Doc,
  })
}

let older: Doc
let newer: Doc
let unpublished: Doc

beforeAll(async () => {
  payload = await getPayload()
  older = await createDoc("older", { publishedAt: "2026-01-01T00:00:00.000Z" })
  newer = await createDoc("newer", { publishedAt: "2026-06-01T00:00:00.000Z" })
  unpublished = await createDoc("unpublished", {
    publishedAt: "2026-07-01T00:00:00.000Z",
    status: "draft",
  })
  // A published doc with unpublished edits on top.
  await payload.update({
    collection: "docs",
    id: newer.id,
    draft: true,
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { title: "newer doc, edited" },
  })
})

beforeEach(() => {
  draft.isEnabled = false
})

describe("queryPublishedDocs", () => {
  it("lists published docs newest first, as readers see them, without their content", async () => {
    const docs = await queryPublishedDocs()
    const ours = docs.filter((doc) => doc.slug.endsWith(run))

    expect(ours.map((doc) => doc.slug)).toEqual([newer.slug, older.slug])
    expect(ours[0]).toMatchObject({ title: "newer doc", summary: "What newer is about" })
    expect(ours[0]).not.toHaveProperty("content")
  })

  it("loads each hero image's thumbnail with its focal point, which the bell crops around", async () => {
    const file = "notifications-hero.webp"
    const data = await readFile(path.join(DOCS_DIR, "getting-started", file))
    const hero = await payload.create({
      collection: "media",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { alt: "The bell", focalX: 20, focalY: 60 },
      file: { data, mimetype: "image/webp", name: `${run}-${file}`, size: data.length },
    })
    await payload.update({
      collection: "docs",
      id: older.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { heroImage: hero.id },
    })

    const doc = (await queryPublishedDocs()).find(({ id }) => id === older.id)
    expect(docThumbnail(doc?.heroImage)).toEqual({
      url: expect.stringContaining("300x"),
      alt: "The bell",
      position: "20% 60%",
    })
  })
})

describe("queryDocBySlug", () => {
  it("returns a doc's published version to readers", async () => {
    expect(await queryDocBySlug(newer.slug)).toMatchObject({
      id: newer.id,
      title: "newer doc",
      content: ARTICLE_CONTENT,
    })
  })

  it("returns nothing for a doc that was never published", async () => {
    expect(await queryDocBySlug(unpublished.slug)).toBeNull()
  })

  it("returns the latest draft in a draft preview", async () => {
    draft.isEnabled = true
    expect(await queryDocBySlug(newer.slug)).toMatchObject({ title: "newer doc, edited" })
    expect(await queryDocBySlug(unpublished.slug)).toMatchObject({ title: "unpublished doc" })
  })

  it("returns nothing for a slug no doc has", async () => {
    expect(await queryDocBySlug(`missing-${run}`)).toBeNull()
  })
})
