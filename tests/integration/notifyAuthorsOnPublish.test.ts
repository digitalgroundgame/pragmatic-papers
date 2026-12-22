import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { Article, User } from "@/payload-types"
import { ARTICLE_PUBLISHED_TYPE } from "@/collections/Articles/hooks/notifyAuthorsOnPublish"
import { INBOX_SLUG, inboxSource, notify } from "@/plugins/notifications/inbox"
import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// Writers hear in the bell when their article goes live: once, on the save that first shows
// it to readers, whatever saves come after. Driven through Payload's real versions.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

let payload: Payload

beforeAll(async () => {
  payload = await getPayload()
})

const inboxOf = async (user: number, key?: number) =>
  (
    await payload.find({
      collection: INBOX_SLUG,
      where: {
        and: [
          { user: { equals: user } },
          { type: { equals: ARTICLE_PUBLISHED_TYPE.slug } },
          ...(key ? [{ key: { equals: String(key) } }] : []),
        ],
      },
      overrideAccess: true,
      pagination: false,
    })
  ).docs

async function publish(id: number, changes: Partial<Article> = {}): Promise<Article> {
  const current = await payload.findByID({
    collection: "articles",
    id,
    draft: true,
    depth: 0,
    overrideAccess: true,
  })
  const { id: _id, createdAt: _c, updatedAt: _u, ...fields } = current
  return payload.update({
    collection: "articles",
    id,
    overrideAccess: true,
    data: { ...fields, ...changes, _status: "published" },
  })
}

describe("notifyAuthorsOnPublish", () => {
  it("tells each author once when their article goes live", async () => {
    const [writer, coauthor, editor] = await Promise.all([
      createUser("writer"),
      createUser("writer"),
      createUser("editor"),
    ])
    const article = await createArticle({ authors: [writer.id, coauthor.id], _status: "draft" })
    expect(await inboxOf(writer.id, article.id)).toHaveLength(0)

    await publish(article.id)

    for (const author of [writer, coauthor]) {
      const [notice, ...rest] = await inboxOf(author.id, article.id)
      expect(rest).toHaveLength(0)
      expect(notice).toMatchObject({
        title: expect.stringContaining(article.title),
        href: `/articles/${article.slug}`,
      })
    }
    // The editor who published it isn't an author.
    expect(await inboxOf(editor.id)).toHaveLength(0)
  })

  it("doesn't tell them again on a later save, an autosave or a re-publish", async () => {
    const writer = await createUser("writer")
    const article = await createArticle({ authors: [writer.id], _status: "draft" })
    await publish(article.id)
    expect(await inboxOf(writer.id, article.id)).toHaveLength(1)

    await publish(article.id, { title: "A new headline" })
    await payload.update({
      collection: "articles",
      id: article.id,
      draft: true,
      autosave: true,
      overrideAccess: true,
      data: { title: "Typing…" },
    })
    await payload.update({
      collection: "articles",
      id: article.id,
      overrideAccess: true,
      data: { _status: "draft" },
    })
    await publish(article.id)

    expect(await inboxOf(writer.id, article.id)).toHaveLength(1)
  })

  it("tells no one when a seed or import publishes it", async () => {
    const writer = await createUser("writer")
    // createArticle saves with `disableRevalidate`, as the seed does.
    await createArticle({ authors: [writer.id] })
    expect(await inboxOf(writer.id)).toHaveLength(0)
  })

  it("moves the notice's link when a live article's slug changes", async () => {
    const writer = await createUser("writer")
    const article = await createArticle({ authors: [writer.id], _status: "draft" })
    await publish(article.id)
    await publish(article.id, { slug: `${article.slug}-renamed` })

    const [notice] = await inboxOf(writer.id, article.id)
    expect(notice?.href).toBe(`/articles/${article.slug}-renamed`)
  })

  it("moves the notice's link when the slug changes while unpublished", async () => {
    const writer = await createUser("writer")
    const article = await createArticle({ authors: [writer.id], _status: "draft" })
    await publish(article.id)
    await payload.update({
      collection: "articles",
      id: article.id,
      overrideAccess: true,
      data: { _status: "draft" },
    })
    await publish(article.id, { slug: `${article.slug}-moved` })

    const notices = await inboxOf(writer.id, article.id)
    expect(notices).toHaveLength(1)
    expect(notices[0]?.href).toBe(`/articles/${article.slug}-moved`)
  })

  it("takes a deleted article's notice out of the bell", async () => {
    const writer = await createUser("writer")
    const article = await createArticle({ authors: [writer.id], _status: "draft" })
    await publish(article.id)
    expect(await inboxOf(writer.id, article.id)).toHaveLength(1)

    await payload.delete({ collection: "articles", id: article.id, overrideAccess: true })
    expect(await inboxOf(writer.id, article.id)).toHaveLength(0)
  })

  it("tells no one about a draft", async () => {
    const writer = await createUser("writer")
    const article = await createArticle({ authors: [writer.id], _status: "draft" })
    // Saved without `disableRevalidate`, so the hook runs and has to decide.
    await payload.update({
      collection: "articles",
      id: article.id,
      draft: true,
      overrideAccess: true,
      data: { title: "Still a draft" },
    })
    expect(await inboxOf(writer.id)).toHaveLength(0)
  })
})

describe("inbox", () => {
  const type = { slug: "test-notice", label: "Test" }

  it("lists a user's own notices of its type, newest first", async () => {
    const [me, someoneElse] = await Promise.all([createUser("writer"), createUser("writer")])
    const told = await notify({ payload }, [me.id, me.id, someoneElse.id], {
      type: type.slug,
      key: "a",
      title: "Older",
      href: "/a",
      date: "2026-01-01T00:00:00.000Z",
    })
    expect(told).toBe(2)
    await notify({ payload }, [me.id], {
      type: type.slug,
      key: "b",
      title: "Newer",
      href: "/b",
      date: "2026-02-01T00:00:00.000Z",
    })
    // Told about "a" already: nothing new.
    expect(
      await notify({ payload }, [me.id], {
        type: type.slug,
        key: "a",
        title: "Older",
        href: "/a",
        date: "2026-01-01T00:00:00.000Z",
      }),
    ).toBe(0)

    const items = await inboxSource({ type }).itemsFor({ payload, user: me as User })
    expect(items.map((item) => item.id)).toEqual(["b", "a"])
    expect(items[0]).toMatchObject({ title: "Newer", href: "/b", date: "2026-02-01T00:00:00.000Z" })
  })

  it("lets a user read only their own notices through the API", async () => {
    const [me, someoneElse] = await Promise.all([createUser("writer"), createUser("writer")])
    await notify({ payload }, [me.id, someoneElse.id], {
      type: type.slug,
      key: "private",
      title: "Mine",
      href: "/p",
      date: "2026-03-01T00:00:00.000Z",
    })
    const { docs } = await payload.find({
      collection: INBOX_SLUG,
      where: { key: { equals: "private" } },
      overrideAccess: false,
      user: me,
    })
    expect(docs.map((doc) => (typeof doc.user === "object" ? doc.user?.id : doc.user))).toEqual([
      me.id,
    ])
    await expect(
      payload.create({
        collection: INBOX_SLUG,
        data: { user: me.id, type: type.slug, key: "x", title: "x", href: "/", date: "2026-01-01" },
        overrideAccess: false,
        user: me,
      }),
    ).rejects.toThrow()
  })
})
