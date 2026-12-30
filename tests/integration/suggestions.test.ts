import { createLocalReq, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { messagesEndpoint } from "@/collections/Suggestions/endpoints/messages"
import { SUGGESTION_TYPE, SUGGESTION_MESSAGE_TYPE } from "@/collections/Suggestions/notifications"
import type { Suggestion, User } from "@/payload-types"
import { INBOX_SLUG } from "@/plugins/notifications/inbox"

import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

let payload: Payload
let raiser: User
let editor: User
let writer: User
let bystander: User

const switchSuggestions = (suggestions: boolean) =>
  payload.updateGlobal({
    slug: "site-settings",
    context: { disableRevalidate: true },
    data: { experiments: { suggestions } },
  })

const raise = (article: number, user: User) =>
  payload.create({
    collection: "suggestions",
    data: { article, reasons: ["hero"], status: "open", waitingOn: "writers" },
    overrideAccess: false,
    user,
  })

const noticesOf = async (user: User, suggestion: Suggestion) =>
  (
    await payload.find({
      collection: INBOX_SLUG,
      where: {
        user: { equals: user.id },
        type: { equals: SUGGESTION_TYPE.slug },
        key: { equals: String(suggestion.id) },
      },
    })
  ).docs

const answer = async (suggestion: Suggestion, user: User, body?: string) => {
  const req = await createLocalReq({ user: { ...user, collection: "users" } }, payload)
  Object.assign(req, { routeParams: { id: String(suggestion.id) }, json: async () => ({ body }) })
  return messagesEndpoint.handler(req)
}

/** The notices of what was last said on this article's suggestion. */
const toldOfAnswer = async (article: number) =>
  (
    await payload.find({
      collection: INBOX_SLUG,
      where: {
        type: { equals: SUGGESTION_MESSAGE_TYPE.slug },
        href: { equals: `/admin/collections/articles/${article}` },
      },
      depth: 0,
    })
  ).docs

beforeAll(async () => {
  payload = await getPayload()
  ;[raiser, editor, writer, bystander] = await Promise.all([
    createUser("editor"),
    createUser("editor"),
    createUser("writer"),
    createUser("writer"),
  ])
  await switchSuggestions(true)
})

describe("article suggestions", () => {
  it("tells its writer and the other editors, once per suggestion, until it's fixed", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const suggestion = await raise(article.id, raiser)

    expect((await noticesOf(editor, suggestion))[0]).toMatchObject({
      title: `New suggestion for “${article.title}”`,
      summary: "Needs hero",
      href: `/admin/collections/articles/${article.id}`,
    })
    expect(await noticesOf(raiser, suggestion)).toHaveLength(0)
    expect((await noticesOf(writer, suggestion))[0]?.title).toBe(
      `New suggestion for your article “${article.title}”`,
    )
    expect(await noticesOf(bystander, suggestion)).toHaveLength(0)

    const fixed = await payload.update({
      collection: "suggestions",
      id: suggestion.id,
      data: { status: "fixed" },
      depth: 0,
      overrideAccess: false,
      user: editor,
    })
    expect(fixed).toMatchObject({ suggestedBy: raiser.id, fixedBy: editor.id })
    expect(await noticesOf(editor, suggestion)).toHaveLength(0)

    const again = await raise(article.id, raiser)
    expect(await noticesOf(editor, again)).toHaveLength(1)
  })

  it("closes the suggestion when its article is trashed, and goes when it's deleted", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const suggestion = await raise(article.id, raiser)
    expect(await noticesOf(editor, suggestion)).toHaveLength(1)

    await payload.update({
      collection: "articles",
      id: article.id,
      data: { deletedAt: new Date().toISOString() },
    })
    const closed = await payload.findByID({ collection: "suggestions", id: suggestion.id })
    expect(closed.status).toBe("fixed")
    expect(await noticesOf(editor, suggestion)).toHaveLength(0)

    await payload.delete({ collection: "articles", id: article.id, trash: true })
    const { totalDocs } = await payload.count({
      collection: "suggestions",
      where: { id: { equals: suggestion.id } },
    })
    expect(totalDocs).toBe(0)
  })

  it("goes back and forth, telling only the other side of the last message", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const suggestion = await raise(article.id, raiser)
    await expect(answer(suggestion, bystander)).rejects.toMatchObject({ status: 403 })
    await expect(answer(suggestion, editor, "Too soon")).rejects.toMatchObject({ status: 409 })

    const rounds: [User, string, User][] = [
      [writer, "Added one", raiser],
      [editor, "A bigger one", writer],
      [writer, "Done", editor],
    ]
    for (const [from, body, to] of rounds) {
      await answer(suggestion, from, body)
      const notices = await toldOfAnswer(article.id)
      expect(notices.map(({ user, summary }) => [user, summary])).toEqual([
        [to.id, `From ${from.name}: ${body}`],
      ])
    }

    const { messages } = await payload.findByID({
      collection: "suggestions",
      id: suggestion.id,
      depth: 0,
    })
    expect(messages?.map(({ kind, body, by }) => [kind, body, by])).toEqual([
      ["ready", "Added one", writer.id],
      ["not-yet", "A bigger one", editor.id],
      ["ready", "Done", writer.id],
    ])

    await payload.update({
      collection: "suggestions",
      id: suggestion.id,
      data: { status: "fixed" },
      overrideAccess: false,
      user: raiser,
    })
    expect(await toldOfAnswer(article.id)).toHaveLength(0)
  })

  it("keeps several open requests on one article apart", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const first = await raise(article.id, raiser)
    const second = await raise(article.id, editor)
    await answer(first, writer)
    const { docs } = await payload.find({
      collection: "suggestions",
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
    const suggestion = await raise(article.id, writer)
    expect((await noticesOf(editor, suggestion))[0]?.title).toBe(
      `${writer.name} wants help with “${article.title}”`,
    )
    expect(await noticesOf(writer, suggestion)).toHaveLength(0)

    await answer(suggestion, writer)
    const told = (await toldOfAnswer(article.id)).map(({ user }) => user)
    expect(told).toEqual(expect.arrayContaining([raiser.id, editor.id]))
    expect(told).not.toContain(writer.id)
  })

  it("is closed by editors, read by the article's writers, and only while switched on", async () => {
    const article = await createArticle({ authors: [writer.id] })
    await expect(raise(article.id, bystander)).rejects.toThrow()
    const suggestion = await raise(article.id, raiser)

    const read = (user?: User) =>
      payload.find({ collection: "suggestions", overrideAccess: false, user })
    await expect(read()).rejects.toThrow()
    expect((await read(writer)).docs.map(({ id }) => id)).toContain(suggestion.id)
    expect((await read(bystander)).totalDocs).toBe(0)
    await expect(
      payload.update({
        collection: "suggestions",
        id: suggestion.id,
        data: { status: "fixed" },
        overrideAccess: false,
        user: writer,
      }),
    ).rejects.toThrow()
    expect((await read(editor)).totalDocs).toBeGreaterThan(0)

    await switchSuggestions(false)
    await expect(read(editor)).rejects.toThrow()
    await switchSuggestions(true)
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
    const suggestion = await raise(article.id, raiser)
    expect(await noticesOf(bystander, suggestion)).toHaveLength(1)
  })
})
