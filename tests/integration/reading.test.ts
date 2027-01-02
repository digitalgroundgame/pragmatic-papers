import config from "@payload-config"
import { handleEndpoints, type Payload } from "payload"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { readerAchievements } from "@/plugins/readerAchievements"
import { setDefaultRewards } from "@/collections/OwnedPieces/defaultRewards"
import type { MyReading, NextGoals } from "@/plugins/achievements"
import { getSiteURL } from "@/utilities/getURL"
import type { Article, User } from "@/payload-types"
import { createArticle, createVolume } from "./helpers/content"
import { testFile } from "./fixtures/media"
import { createUser, getPayload } from "./helpers/testUsers"

// A reader signs up with Discord (stubbed), reads articles and visits, and sees the totals on
// their account; deleting the account, or an article, deletes what was kept.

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

let discordId = 9000
/** Signs a new reader up with Discord, and returns the sign-in's cookies and account. */
async function signUp(): Promise<{ cookie: string; setCookies: string[]; user: User }> {
  const email = `reading-${crypto.randomUUID().slice(0, 8)}@example.com`
  stubDiscord({ id: String(++discordId), email })
  const start = await api("/auth/sign-in/social", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider: "discord", requestSignUp: true, callbackURL: "/account" }),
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
  return { cookie: cookiesFrom(callback), setCookies: callback.headers.getSetCookie(), user }
}

const today = () => new Date().toISOString().slice(0, 10)

const report = (cookie: string, body: Record<string, unknown>) =>
  api("/reading", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ day: today(), ...body }),
  })

const mine = async (cookie: string) => {
  const response = await api("/reading/mine", { headers: { Cookie: cookie } })
  return { status: response.status, body: (await response.json()) as MyReading }
}

const readsOf = async (user: User) =>
  (
    await payload.find({
      collection: "articles-read",
      where: { user: { equals: user.id } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs.map((row) => row.article)

const setAchievements = (achievements: boolean) =>
  payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso: true, comments: true, achievements } },
    context: { disableRevalidate: true },
  })

const createPiece = (key: string) =>
  payload.create({
    collection: "card-pieces",
    data: { name: key, key, kind: "mark", finish: "foil", size: 100, availability: "reward" },
    file: testFile(),
    context: { disableRevalidate: true },
  })

let first: Article
let second: Article
let draft: Article

beforeAll(async () => {
  payload = await getPayload()
  const writer = await createUser("writer")
  first = await createArticle({ authors: [writer.id] })
  second = await createArticle({ authors: [writer.id] })
  draft = await createArticle({ authors: [writer.id], _status: "draft" })
  await createVolume({ articles: [first.id, second.id] })
})

beforeEach(async () => {
  vi.stubEnv("DISCORD_CLIENT_ID", "discord-client")
  vi.stubEnv("DISCORD_CLIENT_SECRET", "discord-secret")
  await setAchievements(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("reading, for achievements", () => {
  it("tells the page someone is signed in, with a cookie it can read", async () => {
    const { setCookies } = await signUp()
    const mark = setCookies.find((cookie) => cookie.startsWith("pp-signed-in=1"))
    expect(mark).toBeDefined()
    expect(mark).not.toMatch(/HttpOnly/i)
  })

  it("keeps a reader's visits and reads, and adds them up on their account", async () => {
    const { cookie, user } = await signUp()

    expect((await report(cookie, {})).status).toBe(204)
    expect((await report(cookie, { article: first.id })).status).toBe(204)
    expect((await report(cookie, { article: first.id })).status).toBe(204)
    expect(await readsOf(user)).toEqual([first.id])

    const stored = await payload.findByID({ collection: "users", id: user.id, depth: 0 })
    expect(stored.reading).toMatchObject({
      daysVisited: 1,
      lastVisitOn: today(),
      currentStreak: 1,
      longestStreak: 1,
    })

    const halfway = (await mine(cookie)).body
    expect(halfway).toMatchObject({ articlesRead: 1, volumesRead: 0 })
    const next = expect.objectContaining({
      title: second.title,
      href: `/articles/${second.slug}`,
    })
    expect(halfway.volumes).toEqual([expect.objectContaining({ articles: 2, read: 1, next })])
    await report(cookie, { article: second.id })
    const { body } = await mine(cookie)
    expect(body.recent.map(({ title }) => title)).toEqual([second.title, first.title])
    expect(body.volumes).toEqual([])
    expect(body).toMatchObject({
      articlesRead: 2,
      volumesRead: 1,
      daysVisited: 1,
      currentStreak: 1,
      longestStreak: 1,
    })
  })

  it("gives the embossed seal for First article once it's published, until an editor clears it", async () => {
    await readerAchievements.seed(payload)
    const find = async () =>
      (
        await payload.find({
          collection: "achievements",
          where: { key: { equals: "first-article" } },
          depth: 0,
        })
      ).docs[0]!
    const { id } = await find()
    const clear = () => payload.update({ collection: "achievements", id, data: { gives: [] } })
    await clear()
    await payload.kv.delete("seeded:achievement-rewards:first-article")
    const { cookie, user } = await signUp()
    await report(cookie, { article: first.id })

    const seal = await createPiece("embossed-seal")
    expect((await find()).gives).toEqual([seal.id])
    const owned = await payload.find({
      collection: "owned-pieces",
      where: { user: { equals: user.id } },
      depth: 0,
    })
    expect(owned.docs).toEqual([expect.objectContaining({ piece: seal.id, source: "earned" })])

    await clear()
    await setDefaultRewards(payload)
    expect((await find()).gives).toEqual([])
  })

  it("awards First article for the first one, with the card pieces it gives", async () => {
    const key = `seal-${crypto.randomUUID()}`
    const piece = await createPiece(key)
    const later = await createPiece(`${key}-later`)
    const before = await signUp()
    await report(before.cookie, { article: first.id })
    await readerAchievements.seed(payload)
    const [achievement] = (
      await payload.find({
        collection: "achievements",
        where: { key: { equals: "first-article" } },
      })
    ).docs
    const give = (gives: number[]) =>
      payload.update({ collection: "achievements", id: achievement!.id, data: { gives } })
    const awardOf = async (user: User) =>
      (
        await payload.find({
          collection: "awards",
          where: {
            and: [{ user: { equals: user.id } }, { achievement: { equals: achievement!.id } }],
          },
        })
      ).docs[0]
    const piecesOf = async (user: User) =>
      (
        await payload.find({
          collection: "owned-pieces",
          where: { and: [{ user: { equals: user.id } }, { revoked: { not_equals: true } }] },
          sort: "piece",
          depth: 0,
        })
      ).docs.map((row) => row.piece)

    // Someone who read one before it gave anything gets the piece when it's added.
    expect(await awardOf(before.user)).toBeTruthy()
    expect(await piecesOf(before.user)).toEqual([])
    await give([piece.id])
    expect(await piecesOf(before.user)).toEqual([piece.id])

    const { cookie, user } = await signUp()
    await report(cookie, {})
    expect(await awardOf(user)).toBeUndefined()
    await report(cookie, { article: first.id, listened: true })
    await report(cookie, { article: second.id })
    expect(await piecesOf(user)).toEqual([piece.id])

    const award = (await awardOf(user))!
    const revoke = (revoked: boolean) =>
      payload.update({
        collection: "awards",
        id: award.id,
        data: { revoked, revokedReason: "Test" },
      })
    await revoke(true)
    expect(await piecesOf(user)).toEqual([])
    await give([piece.id, later.id])
    expect(await piecesOf(user)).toEqual([])
    await revoke(false)
    expect(await piecesOf(user)).toEqual([piece.id, later.id])

    // One an admin took back stays taken back.
    const { docs } = await payload.find({
      collection: "owned-pieces",
      where: { and: [{ user: { equals: user.id } }, { piece: { equals: later.id } }] },
    })
    await payload.update({
      collection: "owned-pieces",
      id: docs[0]!.id,
      data: { revoked: true, revokedReason: "By mistake" },
    })
    await revoke(true)
    await revoke(false)
    expect(await piecesOf(user)).toEqual([piece.id])

    await payload.delete({ collection: "achievements", id: achievement!.id })
    expect(await piecesOf(user)).toEqual([piece.id])
  })

  it("offers what to earn next, and awards it as they listen, comment and finish a volume", async () => {
    // Another test deletes it, and a deleted starter isn't made again.
    await payload.kv.delete("seeded:achievements:first-article")
    await readerAchievements.seed(payload)
    const topics = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        payload.create({
          collection: "topics",
          data: { name: `Topic ${n} ${crypto.randomUUID()}`, slug: `topic-${crypto.randomUUID()}` },
          context: { disableRevalidate: true },
        }),
      ),
    )
    const writer = await createUser("writer")
    const narration = await payload.create({
      collection: "media",
      data: { alt: "" },
      file: testFile(),
      context: { disableRevalidate: true },
    })
    // The article asks for an audio file, and only reads this.
    await payload.db.updateOne({
      collection: "media",
      id: narration.id,
      data: { mimeType: "audio/mpeg" },
    })
    const { id: broadId } = await createArticle({ authors: [writer.id] })
    const broad = await payload.update({
      collection: "articles",
      id: broadId,
      data: {
        topics: topics.map(({ id }) => id),
        narration: narration.id,
        publishedAt: "2099-01-01T00:00:00.000Z",
      },
      context: { disableRevalidate: true },
    })
    const { cookie, user } = await signUp()
    const next = async () => {
      const response = await api("/achievements/next", { headers: { Cookie: cookie } })
      return ((await response.json()) as NextGoals).goals
    }
    const held = async () =>
      (
        await payload.find({
          collection: "awards",
          where: { user: { equals: user.id } },
          depth: 1,
          pagination: false,
        })
      ).docs.map(({ achievement }) => (achievement as { key?: string | null }).key)

    const start = await next()
    expect(start.map(({ rule }) => rule)).toEqual(["firstArticle", "firstListen", "firstComment"])
    expect(start[0]!.article.title).toBe(broad.title)
    expect(start[1]!.article.title).toBe(broad.title)

    await report(cookie, { article: first.id })
    const [closest] = await next()
    expect(closest).toMatchObject({
      rule: "firstVolume",
      article: { title: second.title },
      progress: { done: 1, total: 2 },
    })
    expect(await held()).not.toContain("cover-to-cover")
    await report(cookie, { article: second.id })
    expect(await held()).toEqual(expect.arrayContaining(["first-article", "cover-to-cover"]))

    expect(await held()).not.toContain("explorer")
    await report(cookie, { article: broad.id })
    expect(await held()).toContain("explorer")
    expect(await held()).not.toContain("listener")
    await report(cookie, { article: broad.id, listened: true })
    expect(await held()).toContain("listener")

    expect((await next()).map(({ rule }) => rule)).toEqual(["firstComment"])
    const posted = await api(`/comments/thread/${first.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ body: "A first comment" }),
    })
    expect(posted.status).toBe(201)
    await vi.waitFor(async () => expect(await held()).toContain("first-comment"))
    expect(await next()).toEqual([])

    await payload.delete({
      collection: "articles",
      id: broad.id,
      context: { disableRevalidate: true },
    })
  })

  it("keeps the reader's own day and hour, and when they finished and heard it", async () => {
    const { cookie, user } = await signUp()
    const row = async () =>
      (
        await payload.find({
          collection: "articles-read",
          where: { user: { equals: user.id } },
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]!

    await report(cookie, { article: first.id, hour: 23 })
    expect(await row()).toMatchObject({
      readOn: today(),
      readHour: 23,
      finishedAt: null,
      listenedAt: null,
    })
    await Promise.all([
      report(cookie, { article: first.id, hour: 9, finished: true }),
      report(cookie, { article: first.id, hour: 9, listened: true }),
    ])
    expect(await row()).toMatchObject({
      readHour: 23,
      finishedAt: expect.any(String),
      listenedAt: expect.any(String),
    })
  })

  it("keeps them all when the first reports of an article arrive at once", async () => {
    const { cookie, user } = await signUp()
    await report(cookie, {})
    const statuses = await Promise.all(
      [{}, { finished: true }, { listened: true }].map(
        async (how) => (await report(cookie, { article: second.id, hour: 9, ...how })).status,
      ),
    )
    expect(statuses).toEqual([204, 204, 204])
    const { docs } = await payload.find({
      collection: "articles-read",
      where: { user: { equals: user.id } },
      depth: 0,
      overrideAccess: true,
    })
    expect(docs).toEqual([
      expect.objectContaining({
        finishedAt: expect.any(String),
        listenedAt: expect.any(String),
      }),
    ])
  })

  it("leaves drafts out, and turns away readers who aren't signed in", async () => {
    const { cookie, user } = await signUp()
    expect((await report(cookie, { article: draft.id })).status).toBe(204)
    expect(await readsOf(user)).toEqual([])
    expect((await report("", { article: first.id })).status).toBe(401)
  })

  it("keeps nothing while achievements are switched off", async () => {
    const { cookie, user } = await signUp()
    await setAchievements(false)
    expect((await report(cookie, { article: first.id })).status).toBe(404)
    expect((await mine(cookie)).status).toBe(404)
    expect(await readsOf(user)).toEqual([])
  })

  it("deletes the history with the account, and an article's reads with the article", async () => {
    const reader = await signUp()
    const other = await signUp()
    const gone = await createArticle({ authors: [(await createUser("writer")).id] })
    for (const { cookie } of [reader, other]) {
      await report(cookie, { article: first.id })
      await report(cookie, { article: gone.id })
    }

    await payload.delete({
      collection: "articles",
      id: gone.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
    })
    expect(await readsOf(other.user)).toEqual([first.id])

    await payload.delete({ collection: "users", id: reader.user.id, overrideAccess: true })
    const left = await payload.find({
      collection: "articles-read",
      where: { user: { equals: reader.user.id } },
      overrideAccess: true,
    })
    expect(left.totalDocs).toBe(0)
  })
})
