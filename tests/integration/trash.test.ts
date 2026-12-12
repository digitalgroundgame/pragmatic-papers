import { sql } from "@payloadcms/db-postgres"
import type { Payload } from "payload"
import { createElement, Fragment, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { LatestVolumePanel, MostReadPanel, TopicsPanel } from "@/components/Aside"
import { recordView } from "@/collections/Articles/stats/views/count"
import { articleCountsByTopic } from "@/data/topics"
import type { Article, Media, Page, Topic, User } from "@/payload-types"
import { linkHref } from "@/utilities/linkField"

import { ARTICLE_CONTENT } from "./fixtures/content"
import { testFile } from "./fixtures/media"
import { createArticle, createVolume } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// Articles, Volumes, Pages, Media and Topics have `trash: true`: deleting moves a document to
// the trash, which is an update, so the delete hooks don't run. These drive the real
// collections to check that a trashed document leaves the site and a restored one comes back.

const { revalidatePath, revalidateTag } = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag }))
vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))

let payload: Payload
let admin: User
let editor: User
let writer: User

const now = (): string => new Date().toISOString()
const paths = (): string[] => revalidatePath.mock.calls.map(([path]) => path as string)
const html = async (node: Promise<ReactNode>): Promise<string> =>
  renderToStaticMarkup(createElement(Fragment, null, await node))

const trash = (collection: "articles" | "media" | "pages" | "topics" | "volumes", id: number) =>
  payload.update({ collection, id, overrideAccess: true, data: { deletedAt: now() } })

const restore = (collection: "articles" | "pages" | "volumes", id: number) =>
  payload.update({
    collection,
    where: { id: { equals: id } },
    trash: true,
    overrideAccess: true,
    data: { deletedAt: null, _status: "published" },
  })

const createTopic = (name: string): Promise<Topic> =>
  payload.create({
    collection: "topics",
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { name, slug: name.toLowerCase().replace(/\s+/g, "-") } as unknown as Topic,
  })

beforeAll(async () => {
  payload = await getPayload()
  admin = await createUser("admin")
  editor = await createUser("editor")
  writer = await createUser("writer")
})

afterEach(() => {
  revalidatePath.mockClear()
  revalidateTag.mockClear()
})

describe("a trashed article", () => {
  it("leaves the site and comes back when restored", async () => {
    const article = await createArticle({ authors: [writer.id], title: "Trash Me" })
    const volume = await createVolume({ articles: [article.id] })

    await trash("articles", article.id)
    expect(paths()).toContain(`/articles/${article.slug}`)
    expect(paths()).toContain(`/volumes/${volume.slug}`)

    const found = await payload.find({
      collection: "articles",
      where: { id: { equals: article.id } },
      overrideAccess: false,
    })
    expect(found.docs).toEqual([])
    // Asking for the trash doesn't show it to a reader either.
    const asked = await payload.find({
      collection: "articles",
      where: { id: { equals: article.id } },
      overrideAccess: false,
      trash: true,
    })
    expect(asked.docs).toEqual([])
    // Its volume leaves it out rather than link to a 404.
    const listing = await payload.findByID({ collection: "volumes", id: volume.id, depth: 1 })
    expect(listing.articles).toEqual([])
    // Its search result goes.
    const search = await payload.find({
      collection: "search",
      where: { "doc.relationTo": { equals: "articles" }, "doc.value": { equals: article.id } },
      overrideAccess: true,
    })
    expect(search.docs).toEqual([])

    revalidatePath.mockClear()
    await restore("articles", article.id)
    expect(paths()).toContain(`/articles/${article.slug}`)
    const back = await payload.find({
      collection: "articles",
      where: { id: { equals: article.id } },
      overrideAccess: false,
    })
    expect(back.docs.map((doc) => doc.id)).toEqual([article.id])
  })

  it("keeps its comments, reads and ranking until it's deleted for good", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await payload.updateGlobal({
      slug: "article-recommendations",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { rankings: [{ article: article.id, engagementScore: 1 }] },
    })

    await trash("articles", article.id)
    const kept = await payload.findGlobal({ slug: "article-recommendations", depth: 0 })
    expect(kept.rankings?.map((ranking) => ranking.article)).toEqual([article.id])

    await payload.delete({
      collection: "articles",
      id: article.id,
      trash: true,
      user: admin,
      overrideAccess: false,
    })
    const emptied = await payload.findGlobal({ slug: "article-recommendations", depth: 0 })
    expect(emptied.rankings).toEqual([])
  })

  it("drops out of the aside panels and the topic counts, and counts no views", async () => {
    const topic = await createTopic("Trash Topic")
    const article = await createArticle({ authors: [writer.id], title: "Trashed Read" })
    await payload.update({
      collection: "articles",
      id: article.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { topics: [topic.id] },
    })
    await createVolume({ articles: [article.id] })
    await payload.db.drizzle.execute(sql`
      INSERT INTO article_views (article_id, day, views)
      VALUES (${article.id}, (now() at time zone 'utc')::date, 5)
    `)
    expect(await html(MostReadPanel({}))).toContain("Trashed Read")
    expect(await html(LatestVolumePanel())).toContain("1 article")

    await trash("articles", article.id)

    expect(await html(MostReadPanel({}))).not.toContain("Trashed Read")
    expect(await html(TopicsPanel())).not.toContain("/topics/trash-topic")
    expect((await articleCountsByTopic()).get(topic.id)).toBeUndefined()
    expect(await html(LatestVolumePanel())).toContain("0 articles")
    expect(await recordView(payload, article.id)).toBe(false)
  })
})

describe("who can trash, restore and delete an article", () => {
  const asWriterTrash = (id: number) =>
    payload.update({
      collection: "articles",
      id,
      user: writer,
      overrideAccess: false,
      data: { deletedAt: now() },
    })
  const asWriterBulkTrash = (id: number) =>
    payload.update({
      collection: "articles",
      where: { id: { equals: id } },
      user: writer,
      overrideAccess: false,
      data: { deletedAt: now() },
    })
  const asWriterRestore = (id: number, status?: "draft" | "published") =>
    payload.update({
      collection: "articles",
      where: { id: { equals: id } },
      trash: true,
      user: writer,
      overrideAccess: false,
      data: { deletedAt: null, ...(status ? { _status: status } : {}) },
    })
  const isTrashed = async (id: number): Promise<boolean> => {
    const doc = await payload.findByID({ collection: "articles", id, trash: true, depth: 0 })
    return doc.deletedAt != null
  }
  const ownDraft = () =>
    payload.create({
      collection: "articles",
      draft: true,
      user: writer,
      overrideAccess: false,
      data: {
        title: `Writer draft ${Math.random().toString(36).slice(2, 8)}`,
        content: ARTICLE_CONTENT,
        _status: "draft",
      },
    } as unknown as Parameters<Payload["create"]>[0]) as Promise<Article>

  it("lets a writer trash and restore their own draft, one at a time or in bulk", async () => {
    const draft = await ownDraft()
    await asWriterTrash(draft.id)
    expect(await isTrashed(draft.id)).toBe(true)

    const restored = await asWriterRestore(draft.id, "draft")
    expect(restored.errors).toEqual([])
    expect(await isTrashed(draft.id)).toBe(false)

    const bulk = await asWriterBulkTrash(draft.id)
    expect(bulk.errors).toEqual([])
    expect(await isTrashed(draft.id)).toBe(true)
  })

  it("refuses a writer trashing a live article, even one with an autosaved draft", async () => {
    const live = await payload.create({
      collection: "articles",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        title: "Writer's live article",
        content: ARTICLE_CONTENT,
        authors: [writer.id],
        createdBy: writer.id,
        _status: "published",
      } as unknown as Article,
    })
    // The latest version is now a draft, which delete access is checked against.
    await payload.update({
      collection: "articles",
      id: live.id,
      draft: true,
      user: writer,
      overrideAccess: false,
      data: { title: "Writer's live article, typed" },
    })

    await expect(asWriterTrash(live.id)).rejects.toThrow()
    await expect(asWriterBulkTrash(live.id)).rejects.toThrow()
    expect(await isTrashed(live.id)).toBe(false)
  })

  it("lets a writer restore a trashed article only as a draft", async () => {
    const article = await payload.create({
      collection: "articles",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        title: "Taken down",
        content: ARTICLE_CONTENT,
        createdBy: writer.id,
        _status: "published",
      } as unknown as Article,
    })
    await trash("articles", article.id)

    await expect(asWriterRestore(article.id)).rejects.toThrow()
    await expect(asWriterRestore(article.id, "published")).rejects.toThrow()
    expect(await isTrashed(article.id)).toBe(true)

    await asWriterRestore(article.id, "draft")
    const doc = await payload.findByID({ collection: "articles", id: article.id, depth: 0 })
    expect(doc).toMatchObject({ deletedAt: null, _status: "draft" })
  })

  it("leaves deleting for good to admins", async () => {
    const draft = await ownDraft()
    await asWriterTrash(draft.id)

    for (const user of [writer, editor]) {
      await expect(
        payload.delete({
          collection: "articles",
          id: draft.id,
          trash: true,
          user,
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    }
    expect(await isTrashed(draft.id)).toBe(true)

    await payload.delete({
      collection: "articles",
      id: draft.id,
      trash: true,
      user: admin,
      overrideAccess: false,
    })
    const gone = await payload.find({
      collection: "articles",
      where: { id: { equals: draft.id } },
      trash: true,
    })
    expect(gone.docs).toEqual([])
  })

  it("lets an editor trash a live article", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await payload.update({
      collection: "articles",
      id: article.id,
      user: editor,
      overrideAccess: false,
      data: { deletedAt: now() },
    })
    expect(await isTrashed(article.id)).toBe(true)
  })
})

describe("trashed media", () => {
  const createMedia = (alt: string): Promise<Media> =>
    payload.create({
      collection: "media",
      overrideAccess: true,
      context: { disableRevalidate: true },
      file: testFile(),
      data: { alt } as unknown as Media,
      user: editor,
    })
  const trashAsEditor = (id: number) =>
    payload.update({
      collection: "media",
      id,
      user: editor,
      overrideAccess: false,
      data: { deletedAt: now() },
    })

  it("can't go to the trash while published content uses it", async () => {
    const media = await createMedia("In use - trash")
    await payload.create({
      collection: "articles",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        title: "Uses Trash Media",
        content: ARTICLE_CONTENT,
        heroImage: media.id,
        _status: "published",
      } as unknown as Article,
    })

    await expect(trashAsEditor(media.id)).rejects.toThrow(
      /Can't delete: it's used in "Uses Trash Media"/,
    )
    const stillThere = await payload.findByID({ collection: "media", id: media.id })
    expect(stillThere.deletedAt).toBeFalsy()
  })

  it("goes to the trash when nothing published uses it, and is hidden from readers", async () => {
    const media = await createMedia("Unused - trash")
    await trashAsEditor(media.id)

    const asReader = await payload.find({
      collection: "media",
      where: { id: { equals: media.id } },
      overrideAccess: false,
      trash: true,
    })
    expect(asReader.docs).toEqual([])
    const asStaff = await payload.find({
      collection: "media",
      where: { id: { equals: media.id } },
      user: editor,
      overrideAccess: false,
      trash: true,
    })
    expect(asStaff.docs.map((doc) => doc.id)).toEqual([media.id])
  })
})

describe("trashed pages, volumes and topics", () => {
  it("drops the nav caches, and the nav leaves out a link to a trashed page", async () => {
    const page = await payload.create({
      collection: "pages",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        title: "Trash Nav",
        slug: "trash-nav",
        layout: [{ blockType: "content", columns: [{ size: "full", richText: ARTICLE_CONTENT }] }],
        _status: "published",
      } as unknown as Page,
    })
    await payload.updateGlobal({
      slug: "header",
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: {
        navItems: [
          {
            link: {
              type: "reference",
              label: "Trash Nav",
              reference: { relationTo: "pages", value: page.id },
            },
          },
        ],
      },
    })

    await trash("pages", page.id)
    expect(paths()).toContain("/trash-nav")
    expect(revalidateTag).toHaveBeenCalledWith("global_header", { expire: 0 })

    const header = await payload.findGlobal({ slug: "header", depth: 1 })
    expect(linkHref(header.navItems?.[0]?.link)).toBeNull()

    revalidateTag.mockClear()
    await restore("pages", page.id)
    expect(revalidateTag).toHaveBeenCalledWith("global_header", { expire: 0 })
  })

  it("revalidates a trashed volume's page", async () => {
    const volume = await createVolume()
    await trash("volumes", volume.id)
    expect(paths()).toContain(`/volumes/${volume.slug}`)
    const found = await payload.find({
      collection: "volumes",
      where: { id: { equals: volume.id } },
      overrideAccess: false,
    })
    expect(found.docs).toEqual([])
  })

  it("revalidates a trashed topic's articles and hides it from readers", async () => {
    const topic = await createTopic("Gone Topic")
    const article = await createArticle({ authors: [writer.id] })
    await payload.update({
      collection: "articles",
      id: article.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { topics: [topic.id] },
    })

    await trash("topics", topic.id)
    expect(paths()).toContain(`/articles/${article.slug}`)
    expect(revalidateTag).toHaveBeenCalledWith("global_header", { expire: 0 })

    const found = await payload.find({
      collection: "topics",
      where: { id: { equals: topic.id } },
      overrideAccess: false,
      trash: true,
    })
    expect(found.docs).toEqual([])
    const filed = await payload.findByID({ collection: "articles", id: article.id, depth: 1 })
    expect(filed.topics).toEqual([])
  })
})
