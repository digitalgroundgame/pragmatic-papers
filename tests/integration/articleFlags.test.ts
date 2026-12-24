import { createLocalReq, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { messagesEndpoint } from "@/collections/ArticleFlags/endpoints/messages"
import { ARTICLE_FLAGGED_TYPE, FLAG_MESSAGE_TYPE } from "@/collections/ArticleFlags/notifications"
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
let bystander: User

const switchFlags = (articleFlags: boolean) =>
  payload.updateGlobal({
    slug: "site-settings",
    context: { disableRevalidate: true },
    data: { experiments: { articleFlags } },
  })

const raise = (article: number, user: User) =>
  payload.create({
    collection: "article-flags",
    data: { article, reasons: ["hero"], status: "open", waitingOn: "writers" },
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

const answer = async (flag: ArticleFlag, user: User, body?: string) => {
  const req = await createLocalReq({ user: { ...user, collection: "users" } }, payload)
  Object.assign(req, { routeParams: { id: String(flag.id) }, json: async () => ({ body }) })
  return messagesEndpoint.handler(req)
}

/** The notices of what was last said on this article's flag. */
const toldOfAnswer = async (article: number) =>
  (
    await payload.find({
      collection: INBOX_SLUG,
      where: {
        type: { equals: FLAG_MESSAGE_TYPE.slug },
        href: { equals: `/admin/collections/articles/${article}` },
      },
      depth: 0,
    })
  ).docs

beforeAll(async () => {
  payload = await getPayload()
  ;[flagger, editor, writer, bystander] = await Promise.all([
    createUser("editor"),
    createUser("editor"),
    createUser("writer"),
    createUser("writer"),
  ])
  await switchFlags(true)
})

describe("article flags", () => {
  it("tells its writer and the other editors, once per flag, until it's fixed", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const flag = await raise(article.id, flagger)

    expect((await noticesOf(editor, flag))[0]).toMatchObject({
      title: `“${article.title}” needs work`,
      summary: "Needs hero",
      href: `/admin/collections/articles/${article.id}`,
    })
    expect(await noticesOf(flagger, flag)).toHaveLength(0)
    expect((await noticesOf(writer, flag))[0]?.title).toBe(
      `Your article “${article.title}” needs work`,
    )
    expect(await noticesOf(bystander, flag)).toHaveLength(0)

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

  it("goes back and forth, telling only the other side of the last message", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const flag = await raise(article.id, flagger)
    await expect(answer(flag, bystander)).rejects.toMatchObject({ status: 403 })
    await expect(answer(flag, editor, "Too soon")).rejects.toMatchObject({ status: 409 })

    const rounds: [User, string, User][] = [
      [writer, "Added one", flagger],
      [editor, "A bigger one", writer],
      [writer, "Done", editor],
    ]
    for (const [from, body, to] of rounds) {
      await answer(flag, from, body)
      const notices = await toldOfAnswer(article.id)
      expect(notices.map(({ user, summary }) => [user, summary])).toEqual([
        [to.id, `From ${from.name}: ${body}`],
      ])
    }

    const { messages } = await payload.findByID({
      collection: "article-flags",
      id: flag.id,
      depth: 0,
    })
    expect(messages?.map(({ kind, body, by }) => [kind, body, by])).toEqual([
      ["ready", "Added one", writer.id],
      ["not-yet", "A bigger one", editor.id],
      ["ready", "Done", writer.id],
    ])

    await payload.update({
      collection: "article-flags",
      id: flag.id,
      data: { status: "fixed" },
      overrideAccess: false,
      user: flagger,
    })
    expect(await toldOfAnswer(article.id)).toHaveLength(0)
  })

  it("keeps several open requests on one article apart", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const first = await raise(article.id, flagger)
    const second = await raise(article.id, editor)
    await answer(first, writer)
    const { docs } = await payload.find({
      collection: "article-flags",
      where: { article: { equals: article.id } },
      sort: "id",
    })
    expect(docs.map(({ id, waitingOn }) => [id, waitingOn])).toEqual([
      [first.id, "editor"],
      [second.id, "writers"],
    ])
  })

  it("lets a writer ask for help with their own article, and tells every editor the answer", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const flag = await raise(article.id, writer)
    expect((await noticesOf(editor, flag))[0]?.title).toBe(
      `${writer.name} wants help with “${article.title}”`,
    )
    expect(await noticesOf(writer, flag)).toHaveLength(0)

    await answer(flag, writer)
    const told = (await toldOfAnswer(article.id)).map(({ user }) => user)
    expect(told).toEqual(expect.arrayContaining([flagger.id, editor.id]))
    expect(told).not.toContain(writer.id)
  })

  it("is closed by editors, read by the article's writers, and only while switched on", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await expect(raise(article.id, bystander)).rejects.toThrow()
    const flag = await raise(article.id, flagger)

    const read = (user?: User) =>
      payload.find({ collection: "article-flags", overrideAccess: false, user })
    await expect(read()).rejects.toThrow()
    expect((await read(writer)).docs.map(({ id }) => id)).toContain(flag.id)
    expect((await read(bystander)).totalDocs).toBe(0)
    await expect(
      payload.update({
        collection: "article-flags",
        id: flag.id,
        data: { status: "fixed" },
        overrideAccess: false,
        user: writer,
      }),
    ).rejects.toThrow()
    expect((await read(editor)).totalDocs).toBeGreaterThan(0)

    await switchFlags(false)
    await expect(read(editor)).rejects.toThrow()
    await switchFlags(true)
  })

  it("tells a writer credited only in the latest draft", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await payload.update({
      collection: "articles",
      id: article.id,
      draft: true,
      context: { disableRevalidate: true },
      data: { authors: [writer.id, bystander.id] },
    })
    const flag = await raise(article.id, flagger)
    expect(await noticesOf(bystander, flag)).toHaveLength(1)
  })
})
