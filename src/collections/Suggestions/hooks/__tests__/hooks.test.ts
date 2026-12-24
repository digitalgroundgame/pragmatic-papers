import type { Payload } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Suggestion, User } from "@/payload-types"

vi.mock("@/plugins/notifications/inbox", () => ({
  notify: vi.fn(),
  updateNotices: vi.fn(),
  clearNotices: vi.fn(),
  inboxSource: vi.fn((source) => source),
}))

const { clearNotices, notify, updateNotices } = await import("@/plugins/notifications/inbox")
const { suggestionNotifications } = await import("../../notifications")
const { closeSuggestionsOnTrash, deleteSuggestionsWithArticle } = await import("../articleHooks")
const { clearSuggestionNotices, notifyOfSuggestion } = await import("../notifyOfSuggestion")
const { trackSuggestionStatus } = await import("../trackSuggestionStatus")

const payload = {
  config: { routes: { admin: "/admin" } },
  find: vi.fn(async () => ({ docs: [{ id: 2 }, { id: 3 }] })),
  findByID: vi.fn(async () => ({ title: "Big news", authors: [3], createdBy: 3 })),
  findGlobal: vi.fn(async () => ({ experiments: { suggestions: true } })),
  update: vi.fn(),
  delete: vi.fn(),
}
const req = { payload, user: { id: 1, name: "Edith", roles: ["editor"] } }

const suggestion = (extra: Partial<Suggestion> = {}) =>
  ({ id: 9, article: 5, reasons: ["title", "hero"], status: "open", ...extra }) as Suggestion

const track = (args: object) => trackSuggestionStatus({ req, ...args } as never)
const changed = (doc: Suggestion, previousDoc?: Suggestion, request: object = req) =>
  notifyOfSuggestion({ doc, previousDoc, req: request } as never)

const people = {
  or: [
    { roles: { in: ["editor", "chief-editor", "admin"] } },
    { id: { in: [3] }, roles: { in: ["admin", "chief-editor", "editor", "writer", "narrator"] } },
  ],
}
const target = { type: "suggestion", key: "9" }
type Message = NonNullable<Suggestion["messages"]>[number]
const message = (kind: Message["kind"], day: number, extra: Partial<Message> = {}): Message => ({
  kind,
  at: `2026-12-${day}T12:00:00.000Z`,
  by: 3,
  ...extra,
})
const messageTarget = ({ at }: Message) => ({
  type: "suggestion-message",
  key: `9:${Date.parse(at)}`,
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("trackSuggestionStatus", () => {
  it("credits whoever raises a suggestion, and waits on its writers when that's an editor", async () => {
    expect(await track({ operation: "create", data: { article: 5 } })).toMatchObject({
      suggestedBy: 1,
      fixedBy: null,
      waitingOn: "writers",
    })
  })

  it("opens a writer's request and waits on an editor, whatever status they send", async () => {
    const asked = await trackSuggestionStatus({
      req: { payload, user: { id: 3, roles: ["writer"] } },
      operation: "create",
      data: { article: 5, status: "fixed" },
    } as never)
    expect(asked).toMatchObject({
      suggestedBy: 3,
      waitingOn: "editor",
      status: "open",
      fixedBy: null,
    })
  })

  it("records who fixed it, and forgets them when it's reopened", async () => {
    expect(
      await track({ operation: "update", data: { status: "fixed" }, originalDoc: suggestion() }),
    ).toMatchObject({ fixedBy: 1, fixedAt: expect.any(String) })
    expect(
      await track({
        operation: "update",
        data: { status: "open" },
        originalDoc: suggestion({ status: "fixed" }),
      }),
    ).toMatchObject({ fixedBy: null, fixedAt: null, waitingOn: "writers" })
  })

  it("leaves an edit that keeps the status alone", async () => {
    const data = { note: "More" }
    expect(await track({ operation: "update", data, originalDoc: suggestion() })).toEqual({
      note: "More",
    })
  })

  it("copes with a suggestion made by code, with no user", async () => {
    expect(
      await trackSuggestionStatus({
        req: { payload },
        operation: "create",
        data: { article: 5, status: "fixed" },
      } as never),
    ).toMatchObject({ suggestedBy: null, fixedBy: null, waitingOn: "writers" })
  })
})

describe("notifyOfSuggestion", () => {
  it("tells its writers and the other editors what it needs, linking to its edit page", async () => {
    await changed(suggestion({ note: "Dull" }))
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          and: [people, { id: { not_equals: 1 } }],
        },
      }),
    )
    const notice = {
      ...target,
      summary: "Needs hero, Fix title: Dull",
      href: "/admin/collections/articles/5",
      date: expect.any(String),
    }
    expect(notify).toHaveBeenCalledWith({ payload, req }, [3], {
      ...notice,
      title: "New suggestion for your article “Big news”",
    })
    expect(notify).toHaveBeenCalledWith({ payload, req }, [2], {
      ...notice,
      title: "New suggestion for “Big news”",
    })
  })

  const writer = { payload, user: { id: 3, name: "Pat", roles: ["writer"] } }
  const say = (messages: Message[], extra: Partial<Suggestion> = {}, request: object = req) =>
    changed(
      suggestion({ ...extra, messages }),
      suggestion({ ...extra, messages: messages.slice(0, -1) }),
      request,
    )

  it("says who wants help when a writer raised it", async () => {
    await changed(suggestion(), undefined, writer)
    for (const [, , notice] of vi.mocked(notify).mock.calls) {
      expect(notice.title).toBe("Pat wants help with “Big news”")
    }
    expect(notify).toHaveBeenCalledTimes(2)
  })

  it("tells the editor who raised it when its writer answers", async () => {
    const answer = message("ready", 28, { body: "Done" })
    await say([answer], { suggestedBy: 2 }, writer)
    expect(notify).toHaveBeenCalledExactlyOnceWith({ payload, req: writer }, [2], {
      ...messageTarget(answer),
      title: "“Big news” is ready for another look",
      summary: "From Pat: Done",
      href: "/admin/collections/articles/5",
      date: expect.any(String),
    })
    expect(updateNotices).not.toHaveBeenCalled()
  })

  it("tells the editor who last sent it back, over the one who raised it", async () => {
    payload.find.mockResolvedValueOnce({ docs: [{ id: 2 }, { id: 4 }] })
    const rounds = [message("ready", 27), message("not-yet", 28, { by: 4 }), message("ready", 29)]
    await say(rounds, { suggestedBy: 2 }, writer)
    expect(vi.mocked(notify).mock.calls[0]![1]).toEqual([4])
  })

  it.each([
    ["a writer", 7],
    ["an account since deleted", null],
  ])("tells every editor of an answer when %s raised it", async (_who, suggestedBy) => {
    payload.find.mockResolvedValueOnce({ docs: [{ id: 2 }, { id: 4 }] })
    await say([message("ready", 28)], { suggestedBy }, writer)
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      { payload, req: writer },
      [2, 4],
      expect.objectContaining({ summary: "From Pat" }),
    )
  })

  it.each([
    ["not-yet" as const, "“Big news” isn't ready yet"],
    ["reply" as const, "Edith replied about “Big news”"],
  ])("tells its writers of a %s, in place of the notice it answers", async (kind, title) => {
    const answer = message("ready", 28)
    const back = message(kind, 29, { by: 1, body: "Longer" })
    await say([answer, back])
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      { payload, req },
      [3],
      expect.objectContaining({ ...messageTarget(back), title, summary: "From Edith: Longer" }),
    )
    expect(clearNotices).toHaveBeenCalledExactlyOnceWith({ payload, req }, messageTarget(answer))
  })

  it("takes the last message's notice back when the suggestion is fixed", async () => {
    const messages = [message("ready", 28)]
    await changed(suggestion({ messages, status: "fixed" }), suggestion({ messages }))
    expect(vi.mocked(clearNotices).mock.calls.map(([, cleared]) => cleared)).toEqual([
      target,
      messageTarget(messages[0]!),
    ])
  })

  it("tells every editor when code raised it", async () => {
    await changed(suggestion(), undefined, { payload })
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [people] },
      }),
    )
  })

  it("updates the notice when the reasons change, without telling anyone again", async () => {
    await changed(suggestion({ reasons: ["seo"] }), suggestion())
    expect(updateNotices).toHaveBeenCalledWith({ payload, req }, target, { summary: "Needs SEO" })
    expect(notify).not.toHaveBeenCalled()
  })

  it("takes the notice back once, when it's fixed", async () => {
    await changed(suggestion({ status: "fixed" }), suggestion())
    await changed(suggestion({ status: "fixed" }), suggestion({ status: "fixed" }))
    expect(clearNotices).toHaveBeenCalledExactlyOnceWith({ payload, req }, target)
    expect(notify).not.toHaveBeenCalled()
  })

  it("takes the notice back when the suggestion is deleted", async () => {
    await clearSuggestionNotices({ doc: suggestion(), req } as never)
    expect(clearNotices).toHaveBeenCalledWith({ payload, req }, target)
  })
})

describe("article hooks", () => {
  const save = (doc: object, previousDoc: object) =>
    closeSuggestionsOnTrash({ doc: { id: 5, ...doc }, previousDoc, req } as never)

  it("closes open suggestions only on the save that trashes the article", async () => {
    await save({}, {})
    await save({ deletedAt: "2026-12-27" }, { deletedAt: "2026-12-27" })
    expect(payload.update).not.toHaveBeenCalled()
    await save({ deletedAt: "2026-12-27" }, {})
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { article: { equals: 5 }, status: { equals: "open" } },
        data: { status: "fixed" },
      }),
    )
  })

  it("deletes an article's suggestions with it", async () => {
    await deleteSuggestionsWithArticle({ id: 5, req } as never)
    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ where: { article: { equals: 5 } } }),
    )
  })
})

describe("suggestionNotifications", () => {
  const on = async (role: string) =>
    Promise.all(
      suggestionNotifications().map(({ enabled }) =>
        enabled!(payload as unknown as Payload, { roles: [role] } as unknown as User),
      ),
    )

  it("lists suggestions and replies for staff only, while the experiment is on", async () => {
    expect(await on("editor")).toEqual([true, true])
    expect(await on("writer")).toEqual([true, true])
    expect(await on("member")).toEqual([false, false])
    payload.findGlobal.mockResolvedValue({ experiments: { suggestions: false } })
    expect(await on("editor")).toEqual([false, false])
  })
})
