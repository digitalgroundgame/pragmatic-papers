import type { CheckboxField, CollectionConfig, Config, PayloadRequest } from "payload"
import { beforeEach, describe, expect, it } from "vitest"

import { LIKES_SLUG } from "../constants"
import { deleteArticlesLikes, deleteUsersLikes } from "../hooks/deleteLikes"
import { likesPlugin } from "../index"
import type { LikesPluginConfig, LikesUser } from "../types"
import { fakePayload } from "./fakePayload"

const install = async (options: Partial<LikesPluginConfig> = {}) =>
  likesPlugin({
    currentUser: async () => null,
    readers: () => false,
    admins: () => false,
    likesEditors: () => false,
    ...options,
  })({
    collections: [
      { slug: "users", fields: [] },
      { slug: "articles", fields: [] },
      { slug: "pages", fields: [] },
    ],
    globals: [{ slug: "site-settings", fields: [{ type: "tabs", tabs: [] }] }],
  } as unknown as Config)

const collection = (config: Config, slug: string): CollectionConfig =>
  config.collections!.find((c) => c.slug === slug)!

describe("likesPlugin", () => {
  it("adds the likes, their endpoints, and the hooks that delete them", async () => {
    const config = await install()
    expect(config.endpoints!.map((e) => `${e.method} ${e.path}`)).toEqual([
      "get /likes/mine",
      "get /likes/:id",
      "post /likes/:id",
    ])
    expect(collection(config, "users").hooks?.beforeDelete).toEqual([deleteUsersLikes])
    expect(collection(config, "articles").hooks?.beforeDelete).toEqual([deleteArticlesLikes])
    expect(collection(config, "pages").hooks).toBeUndefined()
    expect(collection(config, LIKES_SLUG).indexes).toEqual([
      { fields: ["user", "article"], unique: true },
    ])
  })

  it("keeps the schema and the delete hooks, without endpoints, when it's disabled", async () => {
    const config = await install({ disabled: true })
    expect(config.endpoints ?? []).toEqual([])
    expect(collection(config, LIKES_SLUG)).toBeDefined()
    expect(collection(config, "users").hooks?.beforeDelete).toEqual([deleteUsersLikes])
  })

  it("adds its settings, with counts hidden to start", async () => {
    const [settings] = (await install()).globals!
    expect(settings).toMatchObject({
      slug: "site-settings",
      fields: [
        {
          tabs: [
            {
              label: "Likes",
              fields: [{ name: "likes", fields: [{ name: "showCounts", defaultValue: false }] }],
            },
          ],
        },
      ],
    })
  })

  it("adds the choice to articles and its default to accounts, for whoever writes", async () => {
    const likesEditors = () => true
    const config = await install({ likesEditors, writes: (user) => user.role === "writer" })
    expect(collection(config, "articles").fields[0]).toMatchObject({
      name: "allowLikes",
      defaultValue: true,
      access: { create: likesEditors, update: likesEditors },
    })
    expect(collection(config, "articles").hooks?.beforeOperation).toHaveLength(1)

    const own = collection(config, "users").fields[0] as CheckboxField
    expect(own).toMatchObject({ name: "defaultAllowLikes", defaultValue: true })
    const shown = (user: object) => own.admin!.condition!(user, user, {} as never)
    expect(shown({ role: "writer" })).toBe(true)
    expect(shown({ role: "member" })).toBe(false)
  })

  it("lets nobody write likes through Payload's API, and only `readers` read them", async () => {
    const { access } = collection(await install({ readers: () => true }), LIKES_SLUG)
    const args = { req: {} } as never
    expect(await access!.read!(args)).toBe(true)
    for (const operation of ["create", "update", "delete"] as const) {
      expect(await access![operation]!(args)).toBe(false)
    }
  })
})

describe("deleting", () => {
  it("an account deletes its likes, and an article deletes its own", async () => {
    const { payload, store } = fakePayload({
      likes: [
        { id: 1, user: 1, article: 10 },
        { id: 2, user: 1, article: 11 },
        { id: 3, user: 2, article: 10 },
        { id: 4, user: 2, article: 11 },
      ],
    })
    const req = { payload } as unknown as PayloadRequest
    await deleteUsersLikes({ id: 1, req } as never)
    expect(store[LIKES_SLUG]!.map((row) => row.id)).toEqual([3, 4])
    await deleteArticlesLikes({ id: 10, req } as never)
    expect(store[LIKES_SLUG]!.map((row) => row.id)).toEqual([4])
  })
})

describe("the endpoints", () => {
  let user: LikesUser | null
  let on: boolean
  let fake: ReturnType<typeof fakePayload>

  beforeEach(() => {
    user = { id: 1 }
    on = true
    fake = fakePayload({
      articles: [
        { id: 10, _status: "published" },
        { id: 11, _status: "draft" },
      ],
    })
  })

  const call = async (method: "get" | "post", id: unknown, body?: unknown) => {
    const config = await install({ enabled: () => on, currentUser: async () => user })
    const response = await config
      .endpoints!.find((e) => e.method === method && e.path === "/likes/:id")!
      .handler({
        payload: fake.payload,
        routeParams: { id },
        json: async () => {
          if (body === "not json") throw new SyntaxError("Unexpected token")
          return body
        },
      } as unknown as PayloadRequest)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    return { status: response.status, body: await response.json() }
  }

  const likedBy = (...users: number[]) => {
    for (const id of users) fake.store[LIKES_SLUG]!.push({ id, user: id, article: 10 })
  }

  it("likes an article once, and takes the like back", async () => {
    const liked = { status: 200, body: { count: null, liked: true, signedIn: true } }
    expect(await call("post", "10", { liked: true })).toEqual(liked)
    expect(await call("post", "10", { liked: true })).toEqual(liked)
    expect(fake.store[LIKES_SLUG]).toEqual([
      expect.objectContaining({ user: 1, article: 10, likedAt: expect.any(String) }),
    ])

    const { body } = await call("post", "10", { liked: false })
    expect(body).toMatchObject({ liked: false })
    expect(fake.store[LIKES_SLUG]).toEqual([])
  })

  it("hides the count from readers unless the settings show it", async () => {
    fake.payload.findGlobal.mockResolvedValue({ likes: { showCounts: false } })
    likedBy(2, 3, 4, 5)
    expect((await call("get", "10")).body).toEqual({ count: null, liked: false, signedIn: true })
    expect((await call("post", "10", { liked: true })).body).toEqual({
      count: null,
      liked: true,
      signedIn: true,
    })
    expect(fake.store[LIKES_SLUG]).toHaveLength(5)
  })

  it("answers 404 for an article whose likes are turned off", async () => {
    fake.store.articles![0]!.allowLikes = false
    expect((await call("get", "10")).status).toBe(404)
    expect((await call("post", "10", { liked: true })).status).toBe(404)
    expect(fake.store[LIKES_SLUG]).toEqual([])
  })

  it("takes back only the reader's own like", async () => {
    likedBy(1, 2, 3, 4)
    expect((await call("post", "10", { liked: false })).body).toMatchObject({ count: 3 })
    expect(fake.store[LIKES_SLUG]!.map((row) => row.user)).toEqual([2, 3, 4])
  })

  it("shows the count from the third like", async () => {
    likedBy(2, 3)
    expect((await call("get", "10")).body).toEqual({ count: null, liked: false, signedIn: true })
    expect((await call("post", "10", { liked: true })).body).toMatchObject({ count: 3 })
  })

  it("shows someone signed out the count, and turns their like away", async () => {
    likedBy(2, 3, 4)
    user = null
    expect((await call("get", "10")).body).toEqual({ count: 3, liked: false, signedIn: false })
    expect((await call("post", "10", { liked: true })).status).toBe(401)
    expect(fake.store[LIKES_SLUG]).toHaveLength(3)
  })

  it.each(["11", "99", "x", "-1", undefined])("answers 404 for article %s", async (id) => {
    expect((await call("get", id)).status).toBe(404)
    expect((await call("post", id, { liked: true })).status).toBe(404)
    expect(fake.store[LIKES_SLUG]).toEqual([])
  })

  it("answers 404 while likes are off", async () => {
    on = false
    expect((await call("get", "10")).status).toBe(404)
    expect((await call("post", "10", { liked: true })).status).toBe(404)
  })

  it.each([undefined, "not json", {}, { liked: "yes" }])("turns away the body %j", async (body) => {
    expect((await call("post", "10", body)).status).toBe(400)
    expect(fake.store[LIKES_SLUG]).toEqual([])
  })

  it("lets the unique index settle two likes at once", async () => {
    likedBy(1)
    // The article is published, and the like isn't there yet when this request looks.
    fake.payload.count
      .mockResolvedValueOnce({ totalDocs: 1 })
      .mockResolvedValueOnce({ totalDocs: 0 })
    expect((await call("post", "10", { liked: true })).body).toMatchObject({ liked: true })
    expect(fake.store[LIKES_SLUG]).toHaveLength(1)
  })

  const mine = async () => {
    const config = await install({ enabled: () => on, currentUser: async () => user })
    const response = await config
      .endpoints!.find((e) => e.path === "/likes/mine")!
      .handler({ payload: fake.payload } as unknown as PayloadRequest)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    return { status: response.status, body: await response.json() }
  }

  it("lists the reader's own likes, newest first, without articles since unpublished", async () => {
    fake.store.articles = [10, 11, 12].map((id) => ({
      id,
      _status: id === 11 ? "draft" : "published",
      title: `Article ${id}`,
      slug: `article-${id}`,
    }))
    fake.store[LIKES_SLUG] = [
      { id: 1, user: 1, article: 10, likedAt: "2026-12-01" },
      { id: 2, user: 1, article: 11, likedAt: "2026-12-02" },
      { id: 3, user: 1, article: 12, likedAt: "2026-12-03" },
      { id: 4, user: 2, article: 10, likedAt: "2026-12-04" },
    ]
    expect(await mine()).toEqual({
      status: 200,
      body: {
        articles: [
          { title: "Article 12", href: "/articles/article-12", image: null, likedAt: "2026-12-03" },
          { title: "Article 10", href: "/articles/article-10", image: null, likedAt: "2026-12-01" },
        ],
      },
    })
  })

  it("lists nobody's likes signed out, or while likes are off", async () => {
    user = null
    expect((await mine()).status).toBe(401)
    on = false
    expect((await mine()).status).toBe(404)
  })

  it("doesn't call a like saved when the database refused it", async () => {
    fake.payload.create.mockRejectedValueOnce(new Error("connection lost"))
    await expect(call("post", "10", { liked: true })).rejects.toThrow("connection lost")
  })
})
