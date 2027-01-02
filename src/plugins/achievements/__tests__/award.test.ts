import type { PayloadRequest } from "payload"
import { describe, expect, it } from "vitest"

import { resolveAchievementsConfig } from ".."
import { awardFirstMember, awardReading, fillFirstMembers, seedAchievements } from "../award"
import { ACHIEVEMENTS_SLUG, AWARDING, AWARDS_SLUG, DELETING_AWARDS } from "../constants"
import { awardOnFirstComment, awardOnMembership, deleteUsersAwards } from "../hooks/users"
import { READS_SLUG } from "../reading/constants"
import type { AchievementDoc, AchievementsPluginConfig } from "../types"

import { fakePayload, starter } from "./fakePayload"

const options: AchievementsPluginConfig = {
  currentUser: async () => null,
  isMember: (user) => Array.isArray(user.roles) && user.roles.includes("member"),
  moderators: () => true,
  admins: () => true,
  earlyMemberLimit: 2,
}
const config = resolveAchievementsConfig(options)

/** The fake's Early member: the first two members. */
const early: AchievementDoc = { id: 1, name: "Early member", rule: "firstMembers", limit: 2 }

const member = (id: number, day: number) => ({
  id,
  roles: ["member"],
  createdAt: `2026-10-${String(day).padStart(2, "0")}T00:00:00.000Z`,
})
const holders = (rows: Record<string, unknown>[], achievement = 1) =>
  rows.filter((row) => row.achievement === achievement).map((row) => row.user)

describe("awardFirstMember", () => {
  it("awards until the limit, as the plugin's own write, once per account", async () => {
    const { payload, store } = fakePayload()

    expect(await awardFirstMember(payload, early, 1)).toBe(true)
    expect(await awardFirstMember(payload, early, 1)).toBe(false)
    expect(await awardFirstMember(payload, early, 2)).toBe(true)
    expect(await awardFirstMember(payload, early, 3)).toBe(false)

    expect(holders(store[AWARDS_SLUG]!)).toEqual([1, 2])
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ context: { [AWARDING]: true }, overrideAccess: true }),
    )
  })

  it("counts revoked rows and rows whose account is gone, so nobody later moves up", async () => {
    const { payload } = fakePayload({
      rows: [
        { id: 1, user: 1, achievement: 1, revoked: true },
        { id: 2, user: null, achievement: 1 },
      ],
    })
    expect(await awardFirstMember(payload, early, 3)).toBe(false)
  })

  it("counts each achievement's awards apart", async () => {
    const { payload } = fakePayload({ rows: [{ id: 1, user: 1, achievement: 5 }] })
    expect(await awardFirstMember(payload, { ...early, limit: 1 }, 2)).toBe(true)
  })

  it("awards nothing without a limit", async () => {
    const { payload } = fakePayload()
    expect(await awardFirstMember(payload, { ...early, limit: null }, 1)).toBe(false)
  })
})

describe("fillFirstMembers", () => {
  it("awards existing members in sign-up order, skipping staff, and is safe to run again", async () => {
    const { payload, store } = fakePayload({
      users: [
        member(3, 3),
        { id: 9, roles: ["editor"], createdAt: "2026-01-01T00:00:00.000Z" },
        member(1, 5),
        member(2, 1),
      ],
    })

    expect(await fillFirstMembers(payload, early, config)).toBe(2)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([2, 3])

    expect(await fillFirstMembers(payload, early, config)).toBe(0)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([2, 3])
  })

  it("leaves room for members already awarded, and fills a raised limit", async () => {
    const { payload, store } = fakePayload({
      users: [member(1, 1), member(2, 2), member(3, 3)],
      rows: [{ id: 1, user: 3, achievement: 1 }],
    })
    expect(await fillFirstMembers(payload, early, config)).toBe(1)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([3, 1])
    expect(await fillFirstMembers(payload, { ...early, limit: 3 }, config)).toBe(1)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([3, 1, 2])
  })

  it("reads every page of users", async () => {
    const users = Array.from({ length: 501 }, (_, i) => ({
      id: i + 1,
      roles: i === 500 ? ["member"] : ["editor"],
      createdAt: `2026-01-01T00:00:${String(i).padStart(4, "0")}`,
    }))
    const { payload, store } = fakePayload({ users })
    expect(await fillFirstMembers(payload, early, config)).toBe(1)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([501])
  })

  it("awards nothing without a limit", async () => {
    const { payload } = fakePayload({ users: [member(1, 1)] })
    expect(await fillFirstMembers(payload, { ...early, limit: null }, config)).toBe(0)
    expect(payload.create).not.toHaveBeenCalled()
  })
})

const NEW_STARTERS = ["listener", "first-comment", "cover-to-cover", "explorer"]

describe("seedAchievements", () => {
  it("creates the starter achievements once per site, and never again once deleted", async () => {
    const { payload, store } = fakePayload({ achievements: [] })

    expect(await seedAchievements(payload, config)).toEqual([
      "Verified",
      "Early member",
      "First article",
      "Email verified",
      "First listen",
      "First comment",
      "First volume",
      "Explorer",
    ])
    expect(store[ACHIEVEMENTS_SLUG]).toEqual([
      // Given by hand to someone the editors vouch for, so it's the badge that shows first.
      expect.objectContaining({ key: "vouched", name: "Verified", rule: "manual", badge: true }),
      expect.objectContaining({ key: "early-member", rule: "firstMembers", limit: 2 }),
      expect.objectContaining({ key: "first-article", rule: "firstArticle", badge: false }),
      // Nearly everyone has it, so it shows no badge.
      expect.objectContaining({ key: "verified", name: "Email verified", badge: false }),
      expect.objectContaining({ key: "listener", rule: "firstListen", badge: false }),
      expect.objectContaining({ key: "first-comment", rule: "firstComment", badge: false }),
      expect.objectContaining({ key: "cover-to-cover", rule: "firstVolume", badge: false }),
      expect.objectContaining({ key: "explorer", rule: "fiveTopics", badge: false }),
    ])

    store[ACHIEVEMENTS_SLUG] = []
    expect(await seedAchievements(payload, config)).toEqual([])
    expect(store[ACHIEVEMENTS_SLUG]).toEqual([])
  })

  it("takes one another deploy already created as seeded, rather than making a second", async () => {
    const { payload, store, kv } = fakePayload({
      achievements: [
        { id: 3, name: "Verified", rule: "manual", badge: true, _order: "a0" },
        { id: 4, name: "First article", rule: "firstArticle", _order: "a0" },
        ...starter().map((row) =>
          row.rule === "verified" ? { ...row, name: "Email verified", badge: false } : row,
        ),
      ],
    })

    for (const key of NEW_STARTERS) kv.set(`seeded:achievements:${key}`, true)
    expect(await seedAchievements(payload, config)).toEqual([])
    expect(store[ACHIEVEMENTS_SLUG]).toHaveLength(4)
    expect(payload.create).not.toHaveBeenCalled()
    // Each takes its starter key, so its badge keeps its look.
    expect(store[ACHIEVEMENTS_SLUG]!.map((doc) => doc.key)).toEqual([
      "vouched",
      "first-article",
      "early-member",
      "verified",
    ])
    expect([...kv.keys()].slice(NEW_STARTERS.length)).toEqual([
      "seeded:achievements:vouched",
      "seeded:achievements:early-member",
      "seeded:achievements:first-article",
      "seeded:achievements:verified",
      "seeded:awards:filled-4",
      "seeded:awards:filled-1",
    ])
  })

  it("adds only the hand-given Verified to a site seeded before it existed", async () => {
    const { payload, store, kv } = fakePayload()
    kv.set("seeded:achievements:early-member", true)
    kv.set("seeded:achievements:first-article", true)
    kv.set("seeded:achievements:verified", true)
    for (const key of NEW_STARTERS) kv.set(`seeded:achievements:${key}`, true)

    expect(await seedAchievements(payload, config)).toEqual(["Verified"])
    expect(store[ACHIEVEMENTS_SLUG]).toContainEqual(
      expect.objectContaining({ name: "Verified", rule: "manual", badge: true }),
    )
  })

  it("fills an Early member that was never filled, once, so a deleted award stays deleted", async () => {
    const { payload, store } = fakePayload({ users: [member(1, 1), member(2, 2), member(3, 3)] })
    await seedAchievements(payload, config)
    expect(holders(store[AWARDS_SLUG]!)).toEqual([1, 2])

    store[AWARDS_SLUG] = store[AWARDS_SLUG]!.filter((row) => row.user !== 1)
    expect(await seedAchievements(payload, config)).toEqual([])
    expect(holders(store[AWARDS_SLUG]!)).toEqual([2])
  })

  it("fills a First article from what readers had already read, dated by their first", async () => {
    const { payload, store } = fakePayload({
      achievements: [{ id: 4, name: "First article", rule: "firstArticle" }],
      rows: [{ id: 1, user: 9, achievement: 4, revoked: true }],
    })
    store[READS_SLUG] = [
      { id: 1, user: 7, article: 2, readAt: "2026-12-02" },
      { id: 2, user: 7, article: 1, readAt: "2026-12-01" },
      { id: 3, user: 9, article: 1, readAt: "2026-12-01" },
    ]
    await seedAchievements(payload, config)
    expect(store[AWARDS_SLUG]!.filter((row) => row.achievement === 4)).toEqual([
      expect.objectContaining({ user: 9, revoked: true }),
      expect.objectContaining({ user: 7, earnedAt: "2026-12-01" }),
    ])
    expect(payload.logger.info).toHaveBeenCalledOnce()
  })

  it("creates nothing when the plugin is disabled in code", async () => {
    const { payload } = fakePayload({ achievements: [] })
    const disabled = resolveAchievementsConfig({ ...options, disabled: true })
    expect(await seedAchievements(payload, disabled)).toEqual([])
    expect(payload.create).not.toHaveBeenCalled()
  })
})

describe("awardReading", () => {
  const achievements = [
    { id: 4, name: "First article", rule: "firstArticle" },
    { id: 5, name: "By hand", rule: "manual" },
  ]

  it("awards it once, and not again after it was revoked", async () => {
    const { payload, store } = fakePayload({
      achievements,
      rows: [{ id: 1, user: 9, achievement: 4, revoked: true }],
    })
    store[READS_SLUG] = [7, 9].map((user) => ({ id: user, user, article: 1, readAt: "2026-12-01" }))
    for (const user of [7, 7, 9]) await awardReading(payload, user, config)
    expect(store[AWARDS_SLUG]!.map(({ user, achievement }) => [user, achievement])).toEqual([
      [9, 4],
      [7, 4],
    ])
  })

  it("logs a failure, since the article was still read", async () => {
    const { payload, store } = fakePayload({ achievements })
    store[READS_SLUG] = [{ id: 1, user: 7, article: 1, readAt: "2026-12-01" }]
    payload.create.mockRejectedValueOnce(new Error("duplicate key"))
    await expect(awardReading(payload, 7, config)).resolves.toBeUndefined()
    expect(payload.logger.error).toHaveBeenCalled()

    payload.find.mockRejectedValueOnce(new Error("database down"))
    await expect(awardReading(payload, 7, config)).resolves.toBeUndefined()
    expect(payload.logger.error).toHaveBeenCalledTimes(2)
  })
})

describe("awardOnFirstComment", () => {
  const achievements = [{ id: 6, name: "First comment", rule: "firstComment" }]
  const commenting = resolveAchievementsConfig({ ...options, firstCommentField: "commentedAt" })
  const at = "2026-12-01"

  it("awards it when the account's first comment is published, once", async () => {
    const users = [{ id: 7, commentedAt: at }, { id: 8 }]
    const { payload, store } = fakePayload({ achievements, users })
    const save = async (doc: object, previousDoc: object, settings = commenting) => {
      const saved: unknown = await awardOnFirstComment(settings)({
        doc,
        previousDoc,
        req: { payload },
      } as never)
      // The save doesn't wait for the award.
      await new Promise((resolve) => setTimeout(resolve))
      return saved
    }

    await save({ id: 7 }, { id: 7 })
    await save({ id: 7, commentedAt: at }, { id: 7, commentedAt: at })
    await save({ id: 7, commentedAt: at }, { id: 7 }, config)
    expect(store[AWARDS_SLUG]).toEqual([])
    await save({ id: 7, commentedAt: at }, { id: 7 })
    await save({ id: 7, commentedAt: at }, { id: 7 })
    expect(holders(store[AWARDS_SLUG]!, 6)).toEqual([7])

    // The comment was rolled back, which leaves the account's field empty.
    await save({ id: 8, commentedAt: at }, { id: 8 })
    expect(payload.create).toHaveBeenCalledTimes(2)
    expect(holders(store[AWARDS_SLUG]!, 6)).toEqual([7])

    payload.find.mockRejectedValueOnce(new Error("database down"))
    await expect(save({ id: 8, commentedAt: at }, { id: 8 })).resolves.toMatchObject({ id: 8 })
    expect(payload.logger.error).toHaveBeenCalledOnce()
  })

  it("fills a new one from everyone who has commented, dated by their first", async () => {
    const users = [{ id: 1, commentedAt: at }, { id: 2, commentedAt: null }, { id: 3 }]
    const { payload, store } = fakePayload({ achievements, users })
    await seedAchievements(payload, commenting)
    const given = store[AWARDS_SLUG]!.filter((row) => row.achievement === 6)
    expect(given).toEqual([expect.objectContaining({ user: 1, earnedAt: at })])
  })
})

describe("awardOnMembership", () => {
  const hook = awardOnMembership(config)
  const run = (
    payload: ReturnType<typeof fakePayload>["payload"],
    doc: object,
    operation: "create" | "update",
    previousDoc?: object,
  ) => hook({ doc, previousDoc, operation, req: { payload } as unknown as PayloadRequest } as never)

  it("awards every first-members achievement to an account made as a member, or that just became one", async () => {
    const { payload, store } = fakePayload()
    store[ACHIEVEMENTS_SLUG]!.push({ id: 5, name: "Founding", rule: "firstMembers", limit: 1 })
    await run(payload, member(1, 1), "create")
    await run(payload, member(2, 2), "update", { id: 2, roles: [] })
    expect(holders(store[AWARDS_SLUG]!)).toEqual([1, 2])
    expect(holders(store[AWARDS_SLUG]!, 5)).toEqual([1])
  })

  it("leaves staff, and an edit to an account that was already a member", async () => {
    const { payload } = fakePayload()
    await run(payload, { id: 1, roles: ["editor"] }, "create")
    await run(payload, member(2, 2), "update", member(2, 2))
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("logs a failure rather than stopping the save", async () => {
    const { payload } = fakePayload()
    payload.count.mockRejectedValueOnce(new Error("down"))
    const doc = member(1, 1)
    await expect(run(payload, doc, "create")).resolves.toBe(doc)
    expect(payload.logger.error).toHaveBeenCalled()
  })
})

describe("deleteUsersAwards", () => {
  it("deletes an account's awards but keeps its first-members ones, without the account", async () => {
    const { payload, store } = fakePayload({
      rows: [
        { id: 1, user: 1, achievement: 1 },
        { id: 2, user: 1, achievement: 2, revoked: true },
        { id: 3, user: 2, achievement: 2, revoked: true },
      ],
    })
    await deleteUsersAwards({ id: 1, req: { payload } } as never)
    expect(store[AWARDS_SLUG]).toEqual([
      { id: 1, user: null, achievement: 1 },
      { id: 3, user: 2, achievement: 2, revoked: true },
    ])
    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ context: { [DELETING_AWARDS]: true } }),
    )
  })

  it("deletes them all when no achievement goes to first members", async () => {
    const { payload, store } = fakePayload({
      achievements: [],
      rows: [{ id: 1, user: 1, achievement: 7 }],
    })
    await deleteUsersAwards({ id: 1, req: { payload } } as never)
    expect(store[AWARDS_SLUG]).toEqual([])
  })
})
