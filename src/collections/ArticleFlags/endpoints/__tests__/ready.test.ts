import type { PayloadRequest } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { readyEndpoint } from "../ready"

const flag = { id: 9, article: 5, status: "open", readyAt: null as string | null }

const payload = {
  findByID: vi.fn(),
  findGlobal: vi.fn(async () => ({ experiments: { articleFlags: true } })),
  update: vi.fn(async ({ data }: { data: object }) => ({ ...flag, ...data })),
}

const answer = (
  body: unknown,
  { found = flag as object | null, authors = [1], role = "writer" } = {},
): Promise<Response> => {
  payload.findByID.mockImplementation(async ({ collection }: { collection: string }) =>
    collection === "articles" ? { title: "Big news", authors, createdBy: null } : found,
  )
  return readyEndpoint.handler({
    payload,
    user: { id: 1, roles: [role] },
    routeParams: { id: "9" },
    json: async () => body,
  } as unknown as PayloadRequest) as Promise<Response>
}

afterEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/article-flags/:id/ready", () => {
  it("records who said it's ready, when, and their reply", async () => {
    const response = await answer({ reply: " Done ", status: "fixed" })
    const data = { reply: "Done", readyAt: expect.any(String), readyBy: 1 }
    expect(await response.json()).toEqual({ doc: { ...flag, ...data } })
    expect(payload.update).toHaveBeenCalledWith(expect.objectContaining({ id: 9, data }))
  })

  it.each([[null], [{ reply: 5 }], [{ reply: " " }]])("takes %j as no reply", async (body) => {
    await answer(body)
    expect(payload.update.mock.calls[0]![0].data).toMatchObject({ reply: null })
  })

  it.each([
    ["someone who isn't on the article", { authors: [2] }, 403],
    ["its author who left the staff", { role: "member" }, 403],
    ["a flag that doesn't exist", { found: null }, 403],
    ["a closed flag", { found: { ...flag, status: "fixed" } }, 409],
    ["a flag already answered", { found: { ...flag, readyAt: "2026-12-28" } }, 409],
  ])("refuses %s", async (_name, options, status) => {
    await expect(answer({}, options)).rejects.toMatchObject({ status })
    expect(payload.update).not.toHaveBeenCalled()
  })
})
