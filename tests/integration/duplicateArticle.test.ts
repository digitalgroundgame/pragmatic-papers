import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { ARTICLE_CONTENT } from "./fixtures/content"
import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const PUBLISHED_AT = "2020-01-01T00:00:00.000Z"
const SUBSTACK_URL = "https://thepragmaticpapers.substack.com/p/original"

let payload: Payload
let editor: User

beforeAll(async () => {
  payload = await getPayload()
  editor = await createUser("editor")
})

describe("duplicating an article", () => {
  it("leaves the publish date and Substack settings behind", async () => {
    const original = await payload.create({
      collection: "articles",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        title: `Duplicated article ${Date.now()}`,
        content: ARTICLE_CONTENT,
        authors: [editor.id],
        _status: "published",
        publishedAt: PUBLISHED_AT,
        syndicateToSubstack: true,
        substackUrl: SUBSTACK_URL,
      } as never,
    })
    expect(original).toMatchObject({
      publishedAt: PUBLISHED_AT,
      syndicateToSubstack: true,
      substackUrl: SUBSTACK_URL,
    })

    const as = {
      user: { ...editor, collection: "users" as const },
      overrideAccess: false,
      context: { disableRevalidate: true },
    }
    // As the admin's Duplicate button asks for it.
    const copy = await payload.duplicate({
      collection: "articles",
      id: original.id,
      data: { _status: "draft" },
      ...as,
    })
    expect(copy.content).toEqual(original.content)
    expect(copy.publishedAt ?? null).toBeNull()
    expect(copy.contentUpdatedAt ?? null).toBeNull()
    expect(copy.syndicateToSubstack).toBe(false)
    expect(copy.substackUrl ?? null).toBeNull()

    const published = await payload.update({
      collection: "articles",
      id: copy.id,
      data: { _status: "published" },
      ...as,
    })
    expect(Date.parse(published.publishedAt!)).toBeGreaterThan(Date.parse(original.createdAt) - 1)
    expect(published.contentUpdatedAt).toBe(published.publishedAt)
  })
})
