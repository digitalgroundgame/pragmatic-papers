import { randomUUID } from "node:crypto"
import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { Redirect } from "@/payload-types"

import { createArticle, createVolume } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

let payload: Payload
let author: number

beforeAll(async () => {
  payload = await getPayload()
  author = (await createUser("writer")).id
})

const redirectFrom = async (from: string): Promise<Redirect | undefined> =>
  (
    await payload.find({
      collection: "redirects",
      where: { from: { equals: from } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]

const rename = (id: number, slug: string, draft: boolean) =>
  payload.update({
    collection: "articles",
    id,
    overrideAccess: true,
    draft,
    data: draft ? { slug } : { slug, _status: "published" },
  })

describe("slug redirects", () => {
  it("redirects a published article's old URL once the new slug is published", async () => {
    const article = await createArticle({ authors: [author] })
    const old = article.slug!
    const renamed = `${old}-renamed`

    await rename(article.id, renamed, true)
    expect(await redirectFrom(`/articles/${old}`)).toBeUndefined()

    await rename(article.id, renamed, false)
    expect((await redirectFrom(`/articles/${old}`))?.to).toMatchObject({
      type: "reference",
      reference: { relationTo: "articles", value: article.id },
    })
  })

  it("keeps every old URL pointing at the document, and drops the one it moves back to", async () => {
    const article = await createArticle({ authors: [author] })
    const a = article.slug!
    const b = `${a}-b`
    const c = `${a}-c`

    await rename(article.id, b, false)
    await rename(article.id, c, false)
    for (const slug of [a, b]) {
      expect((await redirectFrom(`/articles/${slug}`))?.to?.reference?.value).toBe(article.id)
    }

    await rename(article.id, a, false)
    expect(await redirectFrom(`/articles/${a}`)).toBeUndefined()
    expect((await redirectFrom(`/articles/${c}`))?.to?.reference?.value).toBe(article.id)
  })

  it("adds nothing for an article that was never published", async () => {
    const article = await createArticle({ authors: [author], _status: "draft" })
    await rename(article.id, `${article.slug}-renamed`, true)
    expect(await redirectFrom(`/articles/${article.slug}`)).toBeUndefined()
  })

  it("points a hand-made redirect to the old URL at the document", async () => {
    const volume = await createVolume()
    const from = `/hand-made-${randomUUID().slice(0, 8)}`
    await payload.create({
      collection: "redirects",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { from, to: { type: "custom", url: `/volumes/${volume.slug}` } },
    })

    await payload.update({
      collection: "volumes",
      id: volume.id,
      overrideAccess: true,
      data: { slug: `${volume.slug}-special` },
    })

    expect((await redirectFrom(from))?.to).toMatchObject({
      type: "reference",
      reference: { relationTo: "volumes", value: volume.id },
    })
    expect((await redirectFrom(`/volumes/${volume.slug}`))?.to?.reference?.value).toBe(volume.id)
  })

  it("lets a new document take a URL a redirect held", async () => {
    const first = await createArticle({ authors: [author] })
    const slug = first.slug!
    await rename(first.id, `${slug}-moved`, false)
    expect(await redirectFrom(`/articles/${slug}`)).toBeDefined()

    const second = await createArticle({ authors: [author], _status: "draft" })
    await rename(second.id, slug, false)
    expect(await redirectFrom(`/articles/${slug}`)).toBeUndefined()
  })
})
