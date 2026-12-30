import type { PayloadRequest } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { messagesEndpoint } from "../messages"

const ready = { id: "a", kind: "ready", body: null, by: 1, at: "2026-12-28T12:00:00.000Z" }
const notYet = { ...ready, id: "b", kind: "not-yet", body: "Longer", by: 2 }
const suggestion = {
  id: 9,
  article: 5,
  status: "open",
  waitingOn: "writers",
  messages: [] as object[],
}

const payload = {
  findByID: vi.fn(),
  findGlobal: vi.fn(async () => ({ experiments: { suggestions: true } })),
  update: vi.fn(async ({ data }: { data: object }) => ({ ...suggestion, ...data })),
}

const post = (
  body: unknown,
  { found = suggestion as object | null, authors = [1], role = "writer" } = {},
): Promise<Response> => {
  payload.findByID.mockImplementation(async ({ collection }: { collection: string }) =>
    collection === "articles" ? { title: "Big news", authors, createdBy: null } : found,
  )
  return messagesEndpoint.handler({
    payload,
    user: { id: 1, roles: [role] },
    routeParams: { id: "9" },
    json: async () => body,
  } as unknown as PayloadRequest) as Promise<Response>
}

const saved = () => payload.update.mock.calls[0]![0].data

afterEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/suggestions/:id/messages", () => {
  it("adds a writer's answer and hands the suggestion to an editor", async () => {
    const response = await post(
      { body: " Done ", kind: "not-yet" },
      { found: { ...suggestion, messages: [ready, notYet] } },
    )
    expect(saved()).toEqual({
      messages: [ready, notYet, { kind: "ready", body: "Done", by: 1, at: expect.any(String) }],
      waitingOn: "editor",
    })
    expect(await response.json()).toMatchObject({ doc: { id: 9, waitingOn: "editor" } })
  })

  it("lets a writer answer again once a suggestion they answered is reopened", async () => {
    await post({ body: "Now it is" }, { found: { ...suggestion, messages: [ready] } })
    expect(saved()).toMatchObject({ messages: [ready, { kind: "ready" }], waitingOn: "editor" })
  })

  it.each([[null], [{ body: 5 }], [{ body: " " }]])("takes %j as no reply", async (body) => {
    await post(body)
    expect(saved()).toMatchObject({ messages: [{ kind: "ready", body: null }] })
  })

  it.each([
    ["not-yet", "an answer", [ready]],
    ["reply", "a writer's request for help", []],
  ])("sends a suggestion back as %s to %s", async (kind, _what, messages) => {
    const found = { ...suggestion, waitingOn: "editor", messages }
    await post({ body: "Longer" }, { found, role: "editor", authors: [] })
    expect(saved()).toMatchObject({
      messages: [...messages, { kind, body: "Longer" }],
      waitingOn: "writers",
    })
  })

  const editor = { role: "editor" }
  it.each([
    ["someone who isn't on the article", {}, { authors: [2] }, 403],
    ["its author who left the staff", {}, { role: "member" }, 403],
    ["a suggestion that doesn't exist", {}, { found: null }, 403],
    ["a closed suggestion", {}, { found: { ...suggestion, status: "fixed" } }, 409],
    [
      "a writer answering twice",
      {},
      { found: { ...suggestion, waitingOn: "editor", messages: [ready] } },
      409,
    ],
    ["an editor before its writers answer", { body: "More" }, editor, 409],
    [
      "an editor who doesn't say what's missing",
      { body: " " },
      { ...editor, found: { ...suggestion, waitingOn: "editor", messages: [ready] } },
      400,
    ],
  ])("refuses %s", async (_name, body, options, status) => {
    await expect(post(body, options)).rejects.toMatchObject({ status })
    expect(payload.update).not.toHaveBeenCalled()
  })
})
