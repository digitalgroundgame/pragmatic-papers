import config from "@payload-config"
import { handleEndpoints, type Payload } from "payload"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { Article, User } from "@/payload-types"
import type { Likes, MyLikes } from "@/plugins/likes"
import { getSiteURL } from "@/utilities/getURL"
import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// A reader signs up with Discord (stubbed) from an article's Like button, comes back to it and
// likes it; deleting the account, or the article, deletes the like.

vi.mock("next/headers", () => ({
  cookies: () => Promise.reject(new Error("no request scope")),
}))

let payload: Payload
const site = getSiteURL()

function stubDiscord(profile: { id: string; email: string }) {
  vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.startsWith("https://discord.com/api/oauth2/token")) {
      return Promise.resolve(
        Response.json({ access_token: "access", token_type: "Bearer", expires_in: 3600 }),
      )
    }
    if (url.startsWith("https://discord.com/api/users/")) {
      return Promise.resolve(
        Response.json({
          global_name: "Reader",
          ...profile,
          verified: true,
          username: "reader",
          discriminator: "0",
          avatar: null,
        }),
      )
    }
    return Promise.reject(new Error(`unexpected request to ${url}`))
  })
}

const cookiesFrom = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((pair) => !pair?.endsWith("="))
    .join("; ")

const api = (path: string, init: RequestInit = {}) =>
  handleEndpoints({
    config,
    request: new Request(`${site}/api${path}`, {
      ...init,
      headers: { Origin: site, ...init.headers },
    }),
  })

let discordId = 9500
/** Signs a new reader up with Discord, and returns the sign-in's cookies and account. */
async function signUp(
  callbackURL = "/account",
): Promise<{ cookie: string; location: string | null; user: User }> {
  const email = `likes-${crypto.randomUUID().slice(0, 8)}@example.com`
  stubDiscord({ id: String(++discordId), email })
  const start = await api("/auth/sign-in/social", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "discord",
      requestSignUp: true,
      callbackURL,
      errorCallbackURL: "/join?article=an-article",
    }),
  })
  const { url } = (await start.json()) as { url: string }
  const state = new URL(url).searchParams.get("state")
  const callback = await api(`/auth/callback/discord?code=test-code&state=${state}`, {
    headers: { Cookie: cookiesFrom(start) },
  })
  expect(callback.status).toBe(302)
  vi.unstubAllGlobals()
  const user = (await payload.find({ collection: "users", where: { email: { equals: email } } }))
    .docs[0]!
  return { cookie: cookiesFrom(callback), location: callback.headers.get("location"), user }
}

const read = async (article: Article, cookie = "") => {
  const response = await api(`/likes/${article.id}`, { headers: { Cookie: cookie } })
  return { status: response.status, body: (await response.json()) as Likes }
}

const like = async (article: Article, cookie: string, liked = true) => {
  const response = await api(`/likes/${article.id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ liked }),
  })
  return { status: response.status, body: (await response.json()) as Likes }
}

const likersOf = async (article: Article) =>
  (
    await payload.find({
      collection: "article-likes",
      where: { article: { equals: article.id } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs.map((row) => row.user)

const showCounts = (shown: boolean) =>
  payload.updateGlobal({
    slug: "site-settings",
    data: { likes: { showCounts: shown } },
    context: { disableRevalidate: true },
  })

const setSwitches = (switches: { likes: boolean }) =>
  payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso: true, comments: true, ...switches } },
    context: { disableRevalidate: true },
  })

let writer: User

beforeAll(async () => {
  payload = await getPayload()
  writer = await createUser("writer")
})

beforeEach(async () => {
  vi.stubEnv("DISCORD_CLIENT_ID", "discord-client")
  vi.stubEnv("DISCORD_CLIENT_SECRET", "discord-secret")
  await setSwitches({ likes: true })
  await showCounts(false)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("liking articles", () => {
  it("brings a reader who signs in to like an article back to it", async () => {
    const { location } = await signUp("/articles/an-article")
    expect(location).toMatch(/\/articles\/an-article$/)
  })

  it("keeps one like per reader, however often they ask, and takes it back", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const { cookie, user } = await signUp()

    const answers = await Promise.all([like(article, cookie), like(article, cookie)])
    expect(answers.map(({ status }) => status)).toEqual([200, 200])
    expect(await likersOf(article)).toEqual([user.id])
    expect((await read(article, cookie)).body).toEqual({ count: null, liked: true, signedIn: true })
    const mine = await api("/likes/mine", { headers: { Cookie: cookie } })
    expect(((await mine.json()) as MyLikes).articles).toEqual([
      expect.objectContaining({ title: article.title, href: `/articles/${article.slug}` }),
    ])

    expect((await like(article, cookie, false)).body.liked).toBe(false)
    expect(await likersOf(article)).toEqual([])
  })

  it("hides the count until an admin shows it, then shows it from the third like", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const readers = [await signUp(), await signUp(), await signUp()]
    for (const { cookie } of readers.slice(1)) await like(article, cookie)
    await showCounts(true)
    expect((await read(article)).body.count).toBeNull()

    await like(article, readers[0]!.cookie)
    await showCounts(false)
    expect((await read(article)).body.count).toBeNull()
    await showCounts(true)
    expect((await read(article)).body).toEqual({ count: 3, liked: false, signedIn: false })
  })

  it("turns away readers who aren't signed in, drafts, and likes while they're off", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const draft = await createArticle({ authors: [writer.id], _status: "draft" })
    const { cookie } = await signUp()

    expect((await like(article, "")).status).toBe(401)
    expect((await like(draft, cookie)).status).toBe(404)
    await setSwitches({ likes: false })
    expect((await like(article, cookie)).status).toBe(404)
    expect(await likersOf(article)).toEqual([])
    expect(await likersOf(draft)).toEqual([])
  })

  it("takes no likes on an article whose writer turned them off, once that's published", async () => {
    const article = await createArticle({ authors: [writer.id] })
    const { cookie } = await signUp()
    const choose = (data: Partial<Article>, draft: boolean, user: User) =>
      payload.update({
        collection: "articles",
        id: article.id,
        data,
        draft,
        user,
        overrideAccess: false,
        context: { disableRevalidate: true },
      })

    const draft = await choose({ allowLikes: false }, true, writer)
    expect(draft.allowLikes).toBe(false)
    expect((await like(article, cookie)).status).toBe(200)

    await choose({ allowLikes: false, _status: "published" }, false, await createUser("editor"))
    expect((await like(article, cookie)).status).toBe(404)
    expect((await read(article)).status).toBe(404)
  })

  it("starts a writer's new drafts with their own choices, and leaves their others alone", async () => {
    const author = await createUser("writer")
    const start = (data: Partial<Article> = {}) =>
      payload.create({
        collection: "articles",
        data: data as Article,
        draft: true,
        user: author,
        overrideAccess: false,
        context: { disableRevalidate: true },
      })
    const before = await start()
    expect(before).toMatchObject({ allowLikes: true, commenting: "open" })

    await payload.update({
      collection: "users",
      id: author.id,
      data: { defaultAllowLikes: false, defaultCommenting: "off" },
      user: author,
      overrideAccess: false,
      context: { disableRevalidate: true },
    })
    expect(await start()).toMatchObject({ allowLikes: false, commenting: "off" })
    expect(await start({ allowLikes: true })).toMatchObject({ allowLikes: true, commenting: "off" })
    const existing = await payload.findByID({ collection: "articles", id: before.id, draft: true })
    expect(existing).toMatchObject({ allowLikes: true, commenting: "open" })

    const copy = await payload.duplicate({
      collection: "articles",
      id: before.id,
      draft: true,
      user: author,
      overrideAccess: false,
      context: { disableRevalidate: true },
    })
    expect(copy).toMatchObject({ allowLikes: true, commenting: "open" })
  })

  it("keeps a writer's defaults to themselves and admins", async () => {
    const author = await createUser("writer")
    const seenBy = async (user: User | null) =>
      payload.findByID({ collection: "users", id: author.id, user, overrideAccess: false })
    expect(await seenBy(author)).toHaveProperty("defaultCommenting", "open")
    expect(await seenBy(writer)).not.toHaveProperty("defaultCommenting")
    expect(await seenBy(writer)).not.toHaveProperty("defaultAllowLikes")
  })

  it("deletes a reader's likes with their account, and an article's with the article", async () => {
    const kept = await createArticle({ authors: [writer.id] })
    const gone = await createArticle({ authors: [writer.id] })
    const [leaving, staying] = [await signUp(), await signUp()]
    for (const { cookie } of [leaving, staying]) {
      await like(kept, cookie)
      await like(gone, cookie)
    }

    await payload.delete({
      collection: "articles",
      id: gone.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
    })
    expect(await likersOf(gone)).toEqual([])
    await payload.delete({ collection: "users", id: leaving.user.id, overrideAccess: true })
    expect(await likersOf(kept)).toEqual([staying.user.id])
  })
})
