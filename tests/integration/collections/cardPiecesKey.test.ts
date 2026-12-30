import { randomUUID } from "node:crypto"

import { handleEndpoints, type Payload } from "payload"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { testFile } from "../fixtures/media"
import { createUser, getPayload } from "../helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

const KEY = "a-key-for-cards"

describe("the card publishing key", () => {
  let payload: Payload

  beforeAll(async () => {
    payload = await getPayload()
    vi.stubEnv("CARDS_PUBLISH_KEY", KEY)
  })
  afterAll(() => {
    vi.unstubAllEnvs()
  })

  const send = async (
    route: string,
    method = "GET",
    { key = KEY, body = undefined as unknown } = {},
  ) =>
    handleEndpoints({
      config: payload.config,
      request: new Request(`http://localhost:8000/api${route}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        },
        body: body instanceof FormData || body === undefined ? body : JSON.stringify(body),
      }),
    })

  const piece = () => {
    const { data, name, mimetype } = testFile()
    const form = new FormData()
    form.set("_payload", JSON.stringify({ name: "Medal", key: `pin-${randomUUID()}`, kind: "pin" }))
    form.set("file", new File([new Uint8Array(data)], name, { type: mimetype }))
    return form
  }

  it("creates and updates a piece, and can't delete one", async () => {
    const created = await send("/card-pieces", "POST", { body: piece() })
    expect(created.status).toBe(201)
    const { doc } = (await created.json()) as { doc: { id: number } }

    const renamed = await send(`/card-pieces/${doc.id}`, "PATCH", { body: { name: "Gold medal" } })
    expect(renamed.status).toBe(200)
    expect(await payload.findByID({ collection: "card-pieces", id: doc.id })).toMatchObject({
      name: "Gold medal",
    })

    expect((await send(`/card-pieces/${doc.id}`, "DELETE")).status).toBe(403)
  })

  it("refuses any other key", async () => {
    const answer = await send("/card-pieces", "POST", { key: "another", body: piece() })
    expect(answer.status).toBe(403)
  })

  it("signs nobody in, and opens nothing else", async () => {
    const user = await createUser("editor")
    expect(await (await send("/users/me")).json()).toMatchObject({ user: null })
    expect((await send(`/users/${user.id}`, "PATCH", { body: { name: "Me" } })).status).toBe(403)
    expect((await send("/articles", "POST", { body: { title: "Hi" } })).status).toBe(403)

    const { canAccessAdmin, collections } = (await (await send("/access")).json()) as {
      canAccessAdmin?: boolean
      collections: Record<string, { create?: unknown; update?: unknown; delete?: unknown }>
    }
    expect(canAccessAdmin).toBeFalsy()
    const { create, update, delete: remove } = collections["card-pieces"]!
    expect({ create, update, remove }).toEqual({ create: true, update: true, remove: undefined })
  })
})
