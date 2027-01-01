import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

const getSignedInUser = vi.hoisted(() => vi.fn())
vi.mock("@/plugins/sso", () => ({ getSignedInUser }))
vi.mock("@/plugins/signIn", () => ({ ssoOptions: {} }))
vi.mock("@/globals/SiteSettings/experimentOn", () => ({ experimentOn: vi.fn() }))
vi.mock("@/components/Account/findCardPieces", () => ({ findCardPieces: vi.fn() }))

import { deleteReadersCard } from "@/collections/ReaderCards/deleteReadersCard"
import { findCardPieces } from "@/components/Account/findCardPieces"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { getSiteURL } from "@/utilities/getURL"

import { readerCardEndpoints } from ".."

const origin = new URL(getSiteURL()).origin
const design = { paper: "cream-paper", marks: ["gold-seal"], inks: {} }
const image = { src: "/a.webp", width: 1, height: 1 }
const pieces = {
  "cream-paper": { name: "Cream", kind: "paper" as const, image },
  "gold-seal": { name: "Gold seal", kind: "mark" as const, image },
}
let saved: object[]
let owned: object[]
const db = { find: vi.fn(), update: vi.fn(), create: vi.fn(), delete: vi.fn() }

const call = async (
  method: "get" | "put" | "delete",
  { path = "/card/mine", body = undefined as unknown, from = origin } = {},
) => {
  const endpoint = readerCardEndpoints.find(
    (entry) => entry.path === path && entry.method === method,
  )!
  const response = await endpoint.handler({
    headers: new Headers(from ? { origin: from } : {}),
    payload: db,
    json: async () => {
      if (body === undefined) throw new SyntaxError("no body")
      return body
    },
  } as unknown as PayloadRequest)
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(experimentOn).mockResolvedValue(true)
  vi.mocked(findCardPieces).mockResolvedValue(pieces)
  getSignedInUser.mockResolvedValue({ id: 7 })
  owned = []
  db.find.mockImplementation(async ({ collection }) => ({
    docs: collection === "owned-pieces" ? owned : saved,
  }))
  saved = [{ design }]
  db.update.mockResolvedValue({ docs: [{}] })
})

const mine = { user: { equals: 7 } }

describe("/api/card", () => {
  it("reads the signed-in reader's own card, with its pieces", async () => {
    expect(await call("get", { from: "" })).toEqual({ status: 200, body: { design, pieces } })
    expect(db.find).toHaveBeenCalledWith(expect.objectContaining({ where: mine }))
    expect(vi.mocked(findCardPieces).mock.calls[0]![1]).toEqual({
      and: [{ availability: { equals: "open" } }, { key: { in: ["cream-paper", "gold-seal"] } }],
    })
  })

  it("answers with no card for a reader without one, or whose paper was taken back", async () => {
    const none = { status: 200, body: { design: null, pieces: {} } }
    vi.mocked(findCardPieces).mockResolvedValue({ "gold-seal": pieces["gold-seal"] })
    expect(await call("get")).toEqual(none)
    saved = []
    expect(await call("get")).toEqual(none)
  })

  it("changes the card a reader has, and makes one for a reader who has none", async () => {
    expect(await call("put", { body: design })).toEqual({ status: 200, body: { design, pieces } })
    expect(db.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: mine, data: { design } }),
    )
    expect(db.create).not.toHaveBeenCalled()

    db.update.mockResolvedValue({ docs: [] })
    await call("put", { body: design })
    expect(db.create).toHaveBeenCalledWith(expect.objectContaining({ data: { user: 7, design } }))
  })

  it("saves nothing that isn't a card, or that has a piece they can't use", async () => {
    expect((await call("put")).status).toBe(400)
    expect((await call("put", { body: { paper: 4 } })).status).toBe(400)
    const other = await call("put", { body: { ...design, trim: "gold-trim" } })
    expect(other).toMatchObject({ status: 400, body: { message: expect.stringMatching(/Pick/) } })
    expect(db.update).not.toHaveBeenCalled()
  })

  it("goes back to the background", async () => {
    expect((await call("delete")).body).toEqual({ design: null, pieces: {} })
    expect(db.delete).toHaveBeenCalledWith(expect.objectContaining({ where: mine }))
  })

  it("lists what everyone can use, without pins", async () => {
    expect(await call("get", { path: "/card/pieces" })).toEqual({ status: 200, body: pieces })
    expect(vi.mocked(findCardPieces).mock.calls[0]![1]).toEqual({
      and: [{ availability: { equals: "open" } }, { kind: { not_equals: "pin" } }],
    })
  })

  it("adds a reader's own pieces to what they can use, unless they aren't out", async () => {
    owned = [{ piece: 5 }, { piece: 6 }]
    await call("get", { path: "/card/pieces" })
    await call("put", { body: design })
    const usable = {
      or: [
        { availability: { equals: "open" } },
        { and: [{ availability: { not_equals: "unreleased" } }, { id: { in: [5, 6] } }] },
      ],
    }
    const asked = vi.mocked(findCardPieces).mock.calls.map(([, where]) => where)
    expect(asked).toEqual([
      { and: [usable, { kind: { not_equals: "pin" } }] },
      { and: [usable, { key: { in: ["cream-paper", "gold-seal"] } }] },
    ])
    expect(db.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "owned-pieces",
        where: { and: [mine, { revoked: { not_equals: true } }] },
      }),
    )
  })

  it("lists each piece a reader has once, the newest first, without what admins wrote", async () => {
    const seal = { id: 5, key: "gold-seal", availability: "reward" }
    const note = "For a donation"
    owned = [
      { piece: seal, source: "earned", givenAt: "2026-12-02", achievement: { id: 1, name: "A" } },
      {
        piece: { id: 6, key: "cream-paper", availability: "open" },
        source: "earned",
        givenAt: "2026-12-03",
        achievement: { id: 2, name: "First article", rule: "manual" },
      },
      { piece: seal, source: "given", givenAt: null, note },
      { piece: { id: 8, key: "secret", availability: "unreleased" }, source: "given" },
    ]
    expect(await call("get", { path: "/card/owned" })).toEqual({
      status: 200,
      body: {
        owned: [
          {
            key: "cream-paper",
            source: "earned",
            givenAt: "2026-12-03",
            achievement: { id: 2, name: "First article" },
          },
          { key: "gold-seal", source: "given", givenAt: null, achievement: null },
        ],
        pieces,
      },
    })
    owned = []
    expect((await call("get", { path: "/card/owned" })).body).toEqual({ owned: [], pieces: {} })
  })

  it("turns away other sites, readers who aren't signed in, and everyone while it's off", async () => {
    expect((await call("put", { body: design, from: "https://evil.example" })).status).toBe(403)
    expect((await call("delete", { from: "" })).status).toBe(403)
    getSignedInUser.mockResolvedValue(null)
    expect((await call("get")).status).toBe(401)
    expect((await call("put", { body: design })).status).toBe(401)
    vi.mocked(experimentOn).mockResolvedValue(false)
    expect((await call("get")).status).toBe(404)
    expect(db.update).not.toHaveBeenCalled()
    expect(db.delete).not.toHaveBeenCalled()
  })
})

it("deletes a reader's card with their account", async () => {
  await deleteReadersCard({ id: 7, req: { payload: db } } as never)
  expect(db.delete).toHaveBeenCalledWith(
    expect.objectContaining({ collection: "reader-cards", where: mine }),
  )
})
