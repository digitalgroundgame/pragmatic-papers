import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  COMMENTS_SLUG,
  DEFAULT_SETTINGS,
  FIRST_COMMENTED_FIELD,
  VIOLATIONS_SLUG,
} from "../constants"
import { countEndpoint } from "../endpoints/count"
import { THREAD_LIMIT, threadEndpoints } from "../endpoints/thread"
import { isCakeDay } from "../markers"
import { SKIP_MODERATION } from "../hooks/recordModeration"
import type { BadgeInfo, ResolvedCommentsConfig } from "../types"

const site = "https://example.com"
const DAY_MS = 24 * 60 * 60 * 1000
const ada = { id: 7, name: "Ada" }
const STAFF: BadgeInfo = { key: "staff", label: "Staff" }
const EARLY: BadgeInfo = { key: "early-member", label: "Early member" }
const VERIFIED: BadgeInfo = { key: "vouched", label: "Verified" }

const enabled = vi.fn()
const currentUser = vi.fn()
const isVerified = vi.fn()
const extraCheck = vi.fn()
const authorBadges = vi.fn()
const targetWriters = vi.fn()
const lockQuery = vi.fn(async () => ({ rows: [] }))

const config = {
  enabled,
  currentUser,
  isVerified,
  targetSlug: "articles",
  authorsSlug: "users",
  settingsSlug: "site-settings",
  authorFields: ["name"],
  describeAuthor: (author: Record<string, unknown>) => ({
    name: String(author.name),
    image: null,
    badge: author.staff ? STAFF : null,
  }),
  authorBadges,
  targetWriters,
  signInProviders: () => [{ id: "discord", label: "Discord" }],
  baseURL: () => site,
  checks: [extraCheck],
  maxLength: 2000,
  cooldownSeconds: 10,
  newCommenterDays: 7,
  newMemberDays: 30,
} as unknown as ResolvedCommentsConfig

const [get, post] = threadEndpoints(config)

/** What the fake database holds for one test. */
let db: {
  settings: Record<string, unknown>
  comments: Record<string, unknown>[]
  violations: Record<string, unknown>[]
  target: unknown
  parent: unknown
  recent: number
}

const payload = {
  db: {
    defaultIDType: "number",
    // Posting takes an advisory lock on the author inside a transaction.
    beginTransaction: vi.fn(async (): Promise<string | null> => "tx-1"),
    commitTransaction: vi.fn(async () => undefined),
    rollbackTransaction: vi.fn(async () => undefined),
    sessions: { "tx-1": { db: { execute: lockQuery } } },
  },
  find: vi.fn(async ({ collection }: { collection: string }) => ({
    docs: collection === VIOLATIONS_SLUG ? db.violations : db.comments,
  })),
  findGlobal: vi.fn(async () => ({ comments: db.settings })),
  findByID: vi.fn(async ({ collection }: { collection: string }) =>
    collection === COMMENTS_SLUG ? db.parent : db.target,
  ),
  // The cooldown counts recent comments.
  count: vi.fn(async () => ({ totalDocs: db.recent })),
  create: vi.fn(async ({ collection, data }: { collection: string; data: object }) => ({
    id: collection === COMMENTS_SLUG ? 99 : 1,
    createdAt: new Date().toISOString(),
    ...data,
  })),
}

function call(
  endpoint: typeof get,
  { id = "5", body, origin = site }: { id?: string; body?: unknown; origin?: string | null } = {},
) {
  const headers = new Headers(origin ? { origin } : {})
  return endpoint!.handler({
    payload,
    headers,
    routeParams: { id },
    json: async () => body,
  } as unknown as PayloadRequest)
}

const json = async (response: Response) => (await response.json()) as Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  enabled.mockResolvedValue(true)
  currentUser.mockResolvedValue(ada)
  isVerified.mockReturnValue(true)
  extraCheck.mockResolvedValue({ ok: true })
  authorBadges.mockResolvedValue(new Map())
  targetWriters.mockResolvedValue([])
  db = {
    settings: {},
    comments: [],
    violations: [],
    target: { id: 5 },
    parent: null,
    recent: 0,
  }
})

describe("GET /count/:id", () => {
  const count = countEndpoint(config)

  it("counts the comments everyone can see", async () => {
    payload.count.mockResolvedValueOnce({ totalDocs: 1234 })
    const response = await call(count)
    expect(await json(response)).toEqual({ count: 1234 })
    expect(payload.count).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: COMMENTS_SLUG,
        where: { target: { equals: 5 }, status: { equals: "published" } },
      }),
    )
  })

  it("answers 404 wherever the thread does", async () => {
    expect((await call(count, { id: "abc" })).status).toBe(404)
    db.target = { id: 5, commenting: "off" }
    expect((await call(count)).status).toBe(404)
    db.target = null
    expect((await call(count)).status).toBe(404)
    enabled.mockResolvedValue(false)
    expect((await call(count)).status).toBe(404)
  })
})

describe("GET /thread/:id", () => {
  it("answers 404 while comments are off, or for an id that isn't one", async () => {
    expect((await call(get, { id: "abc" })).status).toBe(404)
    expect((await call(get, { id: "-1" })).status).toBe(404)
    enabled.mockResolvedValue(false)
    expect((await call(get)).status).toBe(404)
    expect(payload.find).not.toHaveBeenCalled()
  })

  it("lists the document's comments for a signed-out reader, with the ways to sign in", async () => {
    currentUser.mockResolvedValue(null)
    db.comments = [
      {
        id: 1,
        body: "First",
        status: "published",
        depth: 0,
        parent: null,
        createdAt: "2026-10-13T10:00:00.000Z",
        author: ada,
      },
    ]

    const response = await call(get)

    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    expect(await json(response)).toEqual({
      comments: [expect.objectContaining({ id: 1, body: "First", author: expect.anything() })],
      viewer: null,
      providers: [{ id: "discord", label: "Discord" }],
      maxDepth: DEFAULT_SETTINGS.maxDepth,
      maxLength: 2000,
      truncated: false,
    })
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: COMMENTS_SLUG,
        where: { target: { equals: 5 } },
        sort: "-createdAt",
        limit: THREAD_LIMIT,
        populate: { users: { name: true, createdAt: true, [FIRST_COMMENTED_FIELD]: true } },
      }),
    )
  })

  it("describes a signed-in viewer, their lock and whether they need a verified address", async () => {
    db.settings = { requireVerifiedEmail: true, maxDepth: 2 }
    db.violations = [{ source: "block", createdAt: "2026-01-01T00:00:00.000Z" }]
    isVerified.mockReturnValue(false)

    const body = await json(await call(get))

    expect(body.viewer).toEqual({
      name: "Ada",
      image: null,
      badge: null,
      locked: { until: null },
      needsVerifiedEmail: true,
    })
    expect(body.providers).toEqual([])
    expect(body.maxDepth).toBe(2)
  })
  it("marks a locked document's thread closed, and shows nothing on one with comments off", async () => {
    db.target = { id: 5, commenting: "locked" }
    const locked = await call(get)
    expect(locked.status).toBe(200)
    expect(await json(locked)).toMatchObject({ closed: true })

    db.target = { id: 5, commenting: "off" }
    expect((await call(get)).status).toBe(404)

    db.target = { id: 5, commenting: "open" }
    expect(await json(await call(get))).not.toHaveProperty("closed")
  })
})

describe("badges from outside the plugin", () => {
  const grace = { id: 8, name: "Grace", staff: true }
  const comment = (id: number, author: object) => ({
    id,
    body: "Hi",
    status: "published",
    depth: 0,
    parent: null,
    createdAt: "2026-10-13T10:00:00.000Z",
    author,
  })

  it("asks once for every author shown and the viewer, and shows each one's badge", async () => {
    db.comments = [comment(2, grace), comment(1, ada)]
    authorBadges.mockResolvedValue(
      new Map([
        ["7", EARLY],
        ["8", VERIFIED],
      ]),
    )

    const body = await json(await call(get))

    expect(authorBadges).toHaveBeenCalledOnce()
    expect(authorBadges.mock.calls[0]![0]).toEqual([ada, grace, ada])
    const comments = body.comments as { author: { badge: unknown } }[]
    // Staff wins over a badge from outside.
    expect(comments.map((c) => c.author.badge)).toEqual([EARLY, STAFF])
    expect(body.viewer).toMatchObject({ badge: EARLY })
  })

  it("marks the comments of the document's writers", async () => {
    db.comments = [comment(2, grace), comment(1, ada)]
    targetWriters.mockResolvedValue([8])

    const body = await json(await call(get))

    expect(targetWriters).toHaveBeenCalledOnce()
    expect(targetWriters.mock.calls[0]![0]).toBe(5)
    const comments = body.comments as { author: { writer?: true } }[]
    expect(comments.map((c) => c.author.writer)).toEqual([undefined, true])
  })

  it("marks a writer's comment as theirs as soon as they post it", async () => {
    targetWriters.mockResolvedValue([7])

    const response = await call(post, { body: { body: "Thanks for reading." } })

    expect(((await json(response)).comment as { author: object }).author).toMatchObject({
      writer: true,
    })
  })

  it("shows the author's badge on the comment they just posted", async () => {
    authorBadges.mockResolvedValue(new Map([["7", VERIFIED]]))

    const response = await call(post, { body: { body: "Hello" } })

    expect(((await json(response)).comment as { author: object }).author).toMatchObject({
      badge: VERIFIED,
    })
  })
})

describe("new commenters", () => {
  const ago = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()
  const comment = (id: number, author: object, status = "published") => ({
    id,
    body: "Hi",
    status,
    depth: 0,
    parent: null,
    createdAt: ago(id),
    author,
  })
  const marks = (body: Record<string, unknown>) =>
    (body.comments as { id: number; author: { newcomer?: true } | null }[]).map((c) => [
      c.id,
      c.author?.newcomer,
    ])

  it("marks every comment of an author whose first comment is within the window", async () => {
    const newAda = { ...ada, [FIRST_COMMENTED_FIELD]: ago(3) }
    const grace = { id: 8, name: "Grace", [FIRST_COMMENTED_FIELD]: ago(40) }
    // Newest first, as the database answers.
    db.comments = [comment(1, newAda), comment(2, grace), comment(3, newAda)]
    currentUser.mockResolvedValue(newAda)

    const body = await json(await call(get))

    expect(marks(body)).toEqual([
      [3, true],
      [2, undefined],
      [1, true],
    ])
    expect(body.viewer).toMatchObject({ newcomer: true })
    // Read from the authors' records, with nothing more asked of the database.
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        populate: { users: { name: true, createdAt: true, [FIRST_COMMENTED_FIELD]: true } },
      }),
    )
    expect(payload.count).not.toHaveBeenCalled()
  })

  it("doesn't mark an author who has never had a comment published", async () => {
    const grace = { id: 8, name: "Grace", [FIRST_COMMENTED_FIELD]: null }
    db.comments = [comment(1, grace, "auto-hidden")]
    currentUser.mockResolvedValue(grace)

    const body = await json(await call(get))

    expect(marks(body)).toEqual([[1, undefined]])
    expect(body.viewer).not.toHaveProperty("newcomer")
  })

  it("marks a reader's comment as soon as they post their first, and not once it's held", async () => {
    const first = await json(await call(post, { body: { body: "Hello" } }))
    expect((first.comment as { author: object }).author).toMatchObject({ newcomer: true })

    currentUser.mockResolvedValue({ ...ada, [FIRST_COMMENTED_FIELD]: ago(30) })
    const later = await json(await call(post, { body: { body: "Back again" } }))
    expect((later.comment as { author: object }).author).not.toHaveProperty("newcomer")

    currentUser.mockResolvedValue(ada)
    extraCheck.mockResolvedValue({ ok: false, reason: "Spam" })
    const held = await json(await call(post, { body: { body: "Buy now" } }))
    expect((held.comment as { author: object }).author).not.toHaveProperty("newcomer")
  })

  it("marks nobody when the window is 0 days", async () => {
    const [off] = threadEndpoints({ ...config, newCommenterDays: 0 })
    db.comments = [comment(1, { ...ada, [FIRST_COMMENTED_FIELD]: ago(1) })]

    const response = await off!.handler({
      payload,
      headers: new Headers({ origin: site }),
      routeParams: { id: "5" },
    } as unknown as PayloadRequest)

    expect(marks(await json(response))).toEqual([[1, undefined]])
  })
})

describe("first comments", () => {
  const at = (hour: number) => `2026-10-13T1${hour}:00:00.000Z`
  const comment = (id: number, author: object, status = "published") => ({
    id,
    body: "Hi",
    status,
    depth: 0,
    parent: null,
    createdAt: at(id),
    author,
  })
  const firsts = (body: Record<string, unknown>) =>
    (body.comments as { id: number; firstComment?: true }[]).map((c) => [c.id, c.firstComment])

  it("marks the comment posted when its author's first-commented time says", async () => {
    const first = { ...ada, [FIRST_COMMENTED_FIELD]: at(1) }
    const grace = { id: 8, name: "Grace", [FIRST_COMMENTED_FIELD]: "2026-09-01T00:00:00.000Z" }
    db.comments = [comment(3, first), comment(2, grace), comment(1, first)]

    const body = await json(await call(get))

    expect(firsts(body)).toEqual([
      [1, true],
      [2, undefined],
      [3, undefined],
    ])
  })

  it("doesn't count a held comment as anyone's first", async () => {
    const first = { ...ada, [FIRST_COMMENTED_FIELD]: at(1) }
    db.comments = [comment(1, first, "auto-hidden")]

    const body = await json(await call(get))

    expect(firsts(body)).toEqual([[1, undefined]])
  })

  it("marks a reader's first comment as soon as they post it, and not a later one", async () => {
    const first = await json(await call(post, { body: { body: "Hello" } }))
    expect(first.comment).toMatchObject({ firstComment: true })

    currentUser.mockResolvedValue({ ...ada, [FIRST_COMMENTED_FIELD]: at(0) })
    const later = await json(await call(post, { body: { body: "Hello again" } }))
    expect(later.comment).not.toHaveProperty("firstComment")
  })
})

describe("new members", () => {
  const joined = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY_MS).toISOString()
  const comment = (id: number, author: object) => ({
    id,
    body: "Hi",
    status: "published",
    depth: 0,
    parent: null,
    createdAt: `2026-10-13T1${id}:00:00.000Z`,
    author,
  })

  it("marks authors whose account is under 30 days old, and reads when each joined", async () => {
    currentUser.mockResolvedValue(null)
    db.comments = [
      comment(3, { id: 9, name: "Old", createdAt: joined(400) }),
      comment(2, { id: 8, name: "Recent", createdAt: joined(29) }),
      comment(1, { id: 7, name: "Unknown" }),
    ]

    const body = await json(await call(get))

    const comments = body.comments as { author: { name: string; newMember?: true } }[]
    expect(comments.map((c) => [c.author.name, c.author.newMember])).toEqual([
      ["Unknown", undefined],
      ["Recent", true],
      ["Old", undefined],
    ])
    const populate = payload.find.mock.calls[0]![0] as unknown as {
      populate: Record<string, Record<string, true>>
    }
    expect(populate.populate.users).toMatchObject({ name: true, createdAt: true })
  })

  it("marks nobody when the window is 0 days", async () => {
    const [off] = threadEndpoints({ ...config, newMemberDays: 0 })
    currentUser.mockResolvedValue(null)
    db.comments = [comment(1, { id: 8, name: "Recent", createdAt: joined(1) })]

    const response = await off!.handler({
      payload,
      headers: new Headers({ origin: site }),
      routeParams: { id: "5" },
    } as unknown as PayloadRequest)

    const comments = (await json(response)).comments as { author: object }[]
    expect(comments[0]!.author).not.toHaveProperty("newMember")
  })
})

describe("cake day", () => {
  const on = (iso: string) => new Date(iso)

  it("falls on each anniversary of the account, from its first year on", () => {
    expect(isCakeDay("2025-11-09T23:00:00.000Z", on("2026-11-09T01:00:00.000Z"))).toBe(true)
    expect(isCakeDay(new Date("2020-03-15T00:00:00.000Z"), on("2026-03-15T12:00:00.000Z"))).toBe(
      true,
    )
  })

  it("isn't the day the account was made, or any other day", () => {
    expect(isCakeDay("2026-11-09T01:00:00.000Z", on("2026-11-09T12:00:00.000Z"))).toBe(false)
    expect(isCakeDay("2025-11-09T00:00:00.000Z", on("2026-11-10T00:00:00.000Z"))).toBe(false)
    expect(isCakeDay("2025-12-09T00:00:00.000Z", on("2026-11-09T00:00:00.000Z"))).toBe(false)
  })

  it("moves a 29 February account to the 28th outside leap years", () => {
    expect(isCakeDay("2024-02-29T00:00:00.000Z", on("2025-02-28T00:00:00.000Z"))).toBe(true)
    expect(isCakeDay("2024-02-29T00:00:00.000Z", on("2028-02-28T00:00:00.000Z"))).toBe(false)
    expect(isCakeDay("2024-02-29T00:00:00.000Z", on("2028-02-29T00:00:00.000Z"))).toBe(true)
  })

  it("isn't anyone's without a readable date", () => {
    expect(isCakeDay(undefined)).toBe(false)
    expect(isCakeDay("soon")).toBe(false)
  })

  it("marks an author on their cake day in the thread", async () => {
    currentUser.mockResolvedValue(null)
    const now = new Date()
    const yearAgo = new Date(now)
    yearAgo.setUTCFullYear(now.getUTCFullYear() - 1)
    db.comments = [
      {
        id: 1,
        body: "Hi",
        status: "published",
        depth: 0,
        parent: null,
        createdAt: "2026-10-13T10:00:00.000Z",
        author: { id: 8, name: "Grace", createdAt: yearAgo.toISOString() },
      },
    ]

    const body = await json(await call(get))

    expect((body.comments as { author: object }[])[0]!.author).toMatchObject({ cakeDay: true })
  })
})

describe("a thread past the limit", () => {
  it("shows its newest comments, oldest first, and says older ones were left out", async () => {
    currentUser.mockResolvedValue(null)
    const comment = (id: number) => ({
      id,
      body: `#${id}`,
      status: "published",
      depth: 0,
      parent: null,
      createdAt: `2026-10-13T1${id}:00:00.000Z`,
      author: ada,
    })
    payload.find.mockResolvedValueOnce({ docs: [comment(3), comment(2)], totalDocs: 3 } as never)

    const body = await json(await call(get))

    expect((body.comments as { id: number }[]).map(({ id }) => id)).toEqual([2, 3])
    expect(body.truncated).toBe(true)
  })
})

// Posting for real (signing in, other sites, locked, blocked and unverified authors, locked
// articles, empty bodies, held comments, the cooldown and replies) runs against a real database
// in tests/integration/comments.test.ts. These cover what it doesn't reach: a missing origin,
// the cooldown's header and transaction, a locked author's date, and refused replies.
describe("POST /thread/:id", () => {
  const send = (body: unknown, options: { origin?: string | null } = {}) =>
    call(post, { body, ...options })

  it("refuses a post from another site, or with no origin", async () => {
    expect((await send({ body: "Hi" }, { origin: "https://evil.test" })).status).toBe(403)
    expect((await send({ body: "Hi" }, { origin: null })).status).toBe(403)
    expect(currentUser).not.toHaveBeenCalled()
  })

  it("refuses a locked author, saying until when", async () => {
    db.violations = [
      { source: "check", createdAt: new Date().toISOString() },
      { source: "check", createdAt: new Date().toISOString() },
      { source: "check", createdAt: new Date().toISOString() },
    ]
    const response = await send({ body: "Hi" })
    expect(response.status).toBe(403)
    const body = await json(response)
    expect(body.message).toMatch(/too many of its comments/)
    expect(typeof body.lockedUntil).toBe("string")
  })

  it("slows down an author who just commented", async () => {
    db.recent = 1
    const response = await send({ body: "Again" })
    expect(response.status).toBe(429)
    expect(response.headers.get("Retry-After")).toBe("10")
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("answers 404 while comments are off, or for an id that isn't one", async () => {
    expect((await call(post, { id: "0", body: { body: "Hi" } })).status).toBe(404)
    enabled.mockResolvedValue(false)
    expect((await send({ body: "Hi" })).status).toBe(404)
  })

  it("posts a published comment, and skips the moderation hook", async () => {
    const response = await send({ body: "  Thanks  " })

    expect(response.status).toBe(201)
    expect(await json(response)).toEqual({
      comment: expect.objectContaining({ id: 99, body: "Thanks", depth: 0, parentId: null }),
    })
    expect(payload.create).toHaveBeenCalledTimes(1)
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: COMMENTS_SLUG,
        data: expect.objectContaining({ status: "published", target: 5, author: 7, depth: 0 }),
        context: { [SKIP_MODERATION]: true },
      }),
    )
  })

  describe("the cooldown, against two posts at once", () => {
    const order = (mock: { mock: { invocationCallOrder: number[] } }) =>
      mock.mock.invocationCallOrder[0]!

    /** The SQL text of the lock query, with its parameters. */
    const lockSQL = () => {
      const [[query]] = lockQuery.mock.calls as unknown as [[{ queryChunks: unknown[] }]]
      return JSON.stringify(query.queryChunks)
    }

    it("locks the author before counting, and counts and creates in the same transaction", async () => {
      expect((await send({ body: "Hi" })).status).toBe(201)

      expect(lockQuery).toHaveBeenCalledTimes(1)
      expect(lockSQL()).toContain("pg_advisory_xact_lock")
      expect(lockSQL()).toContain('"7"')
      expect(order(payload.db.beginTransaction)).toBeLessThan(order(lockQuery))
      expect(order(lockQuery)).toBeLessThan(order(payload.count))
      expect(order(payload.create)).toBeLessThan(order(payload.db.commitTransaction))
      // Each step runs on the request, which carries the transaction.
      const [[{ req }]] = payload.count.mock.calls as unknown as [[{ req: PayloadRequest }]]
      expect(payload.create.mock.calls[0]).toEqual([expect.objectContaining({ req })])
      expect(payload.db.commitTransaction).toHaveBeenCalledWith("tx-1")
      expect(payload.db.rollbackTransaction).not.toHaveBeenCalled()
    })

    it("rolls back a post the cooldown refuses", async () => {
      db.recent = 1
      expect((await send({ body: "Again" })).status).toBe(429)
      expect(payload.db.rollbackTransaction).toHaveBeenCalledWith("tx-1")
      expect(payload.db.commitTransaction).not.toHaveBeenCalled()
    })

    it("rolls back when creating the comment fails", async () => {
      payload.create.mockRejectedValueOnce(new Error("database went away"))
      await expect(send({ body: "Hi" })).rejects.toThrow("database went away")
      expect(payload.db.rollbackTransaction).toHaveBeenCalledWith("tx-1")
      expect(payload.db.commitTransaction).not.toHaveBeenCalled()
    })

    it("posts nothing when the lock can't be taken", async () => {
      lockQuery.mockRejectedValueOnce(new Error("lock timeout"))
      await expect(send({ body: "Hi" })).rejects.toThrow("lock timeout")
      expect(payload.count).not.toHaveBeenCalled()
      expect(payload.create).not.toHaveBeenCalled()
      expect(payload.db.rollbackTransaction).toHaveBeenCalledWith("tx-1")
    })

    it("refuses to post without a transaction to hold the lock", async () => {
      payload.db.beginTransaction.mockResolvedValueOnce(null)
      await expect(send({ body: "Hi" })).rejects.toThrow(/needs a database transaction/)
      expect(payload.create).not.toHaveBeenCalled()
    })
  })

  describe("a reply", () => {
    it("is refused under a comment that's gone, hidden or on another document", async () => {
      for (const parent of [
        null,
        { target: 5, status: "hidden", depth: 0 },
        { target: 6, status: "published", depth: 0 },
      ]) {
        db.parent = parent
        const response = await send({ body: "Hm", parentId: 3 })
        expect(response.status).toBe(400)
        expect((await json(response)).message).toMatch(/no longer there/)
      }
      expect((await send({ body: "Hm", parentId: "x" })).status).toBe(400)
    })

    it("is refused past the reply depth, which can switch replies off", async () => {
      db.parent = { target: 5, status: "published", depth: 1 }
      db.settings = { maxDepth: 1 }
      expect((await json(await send({ body: "Deep", parentId: 3 }))).message).toBe(
        "Replies are limited to 1 levels here.",
      )

      db.parent = { target: 5, status: "published" }
      db.settings = { maxDepth: 0 }
      expect((await json(await send({ body: "Deep", parentId: 3 }))).message).toBe(
        "Replies are off here.",
      )
    })
  })
})

describe("readSettings", () => {
  it("fills in whatever an admin hasn't saved", async () => {
    db.settings = { maxDepth: 3, blockDuplicates: false, maxLinks: "x" }
    await call(get)
    expect(payload.findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "site-settings", overrideAccess: true }),
    )
    const { readSettings } = await import("../settings")
    expect(await readSettings({ settingsSlug: "site-settings" }, payload as never)).toEqual({
      ...DEFAULT_SETTINGS,
      maxDepth: 3,
      blockDuplicates: false,
    })
  })
})
