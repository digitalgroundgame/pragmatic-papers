import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { ARTICLE_FLAGGED_TYPE } from "@/collections/ArticleFlags/notifications"
import type { ArticleFlag, User } from "@/payload-types"
import { INBOX_SLUG } from "@/plugins/notifications/inbox"

import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

let payload: Payload
let flagger: User
let editor: User
let writer: User

const switchFlags = (articleFlags: boolean) =>
  payload.updateGlobal({
    slug: "site-settings",
    context: { disableRevalidate: true },
    data: { experiments: { articleFlags } },
  })

const raise = (article: number, user: User) =>
  payload.create({
    collection: "article-flags",
    data: { article, reasons: ["hero"], status: "open" },
    overrideAccess: false,
    user,
  })

const noticesOf = async (user: User, flag: ArticleFlag) =>
  (
    await payload.find({
      collection: INBOX_SLUG,
      where: {
        user: { equals: user.id },
        type: { equals: ARTICLE_FLAGGED_TYPE.slug },
        key: { equals: String(flag.id) },
      },
    })
  ).docs

beforeAll(async () => {
  payload = await getPayload()
  ;[flagger, editor, writer] = await Promise.all([
    createUser("editor"),
    createUser("editor"),
    createUser("writer"),
  ])
  await switchFlags(true)
})

describe("article flags", () => {
  it("tells the other editors, once per flag, until it's fixed", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const flag = await raise(article.id, flagger)

    expect((await noticesOf(editor, flag))[0]).toMatchObject({
      title: `“${article.title}” needs work`,
      summary: "Needs hero",
      href: `/admin/collections/articles/${article.id}`,
    })
    expect(await noticesOf(flagger, flag)).toHaveLength(0)
    expect(await noticesOf(writer, flag)).toHaveLength(0)
    await expect(raise(article.id, editor)).rejects.toThrow(/already flagged/)

    const fixed = await payload.update({
      collection: "article-flags",
      id: flag.id,
      data: { status: "fixed" },
      depth: 0,
      overrideAccess: false,
      user: editor,
    })
    expect(fixed).toMatchObject({ flaggedBy: flagger.id, fixedBy: editor.id })
    expect(await noticesOf(editor, flag)).toHaveLength(0)

    const again = await raise(article.id, flagger)
    expect(await noticesOf(editor, again)).toHaveLength(1)
  })

  it("closes the flag when its article is trashed, and goes when it's deleted", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const flag = await raise(article.id, flagger)
    expect(await noticesOf(editor, flag)).toHaveLength(1)

    await payload.update({
      collection: "articles",
      id: article.id,
      data: { deletedAt: new Date().toISOString() },
    })
    const closed = await payload.findByID({ collection: "article-flags", id: flag.id })
    expect(closed.status).toBe("fixed")
    expect(await noticesOf(editor, flag)).toHaveLength(0)

    await payload.delete({ collection: "articles", id: article.id, trash: true })
    const { totalDocs } = await payload.count({
      collection: "article-flags",
      where: { id: { equals: flag.id } },
    })
    expect(totalDocs).toBe(0)
  })

  it("is for editors, and only while switched on", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await expect(raise(article.id, writer)).rejects.toThrow()
    await raise(article.id, flagger)

    const read = (user?: User) =>
      payload.find({ collection: "article-flags", overrideAccess: false, user })
    await expect(read()).rejects.toThrow()
    await expect(read(writer)).rejects.toThrow()
    expect((await read(editor)).totalDocs).toBeGreaterThan(0)

    await switchFlags(false)
    await expect(read(editor)).rejects.toThrow()
    await switchFlags(true)
  })
})
