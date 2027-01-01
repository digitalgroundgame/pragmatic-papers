import { randomUUID } from "node:crypto"

import config from "@payload-config"
import { handleEndpoints, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { MyCard, MyPieces } from "@/endpoints/readerCard"
import type { CardPiece, User } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"

import { testFile } from "./fixtures/media"
import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))
vi.mock("next/headers", () => ({
  cookies: () => Promise.reject(new Error("no request scope")),
}))

let payload: Payload
const site = getSiteURL()

const api = (path: string, init: RequestInit = {}) =>
  handleEndpoints({
    config,
    request: new Request(`${site}/api${path}`, {
      ...init,
      headers: { Origin: site, "Content-Type": "application/json", ...init.headers },
    }),
  })

/** Signs someone in, and returns what they can do with their card. */
async function signIn(user: User) {
  const login = await api("/users/login", {
    method: "POST",
    body: JSON.stringify({ email: user.email, password: "test-password" }),
  })
  const Cookie = login.headers.getSetCookie()[0]!.split(";")[0]!
  const card = async (method = "GET", design?: object) => {
    const response = await api("/card/mine", {
      method,
      headers: { Cookie },
      body: design && JSON.stringify(design),
    })
    return { status: response.status, body: (await response.json()) as MyCard }
  }
  const owned = async () =>
    (await (await api("/card/owned", { headers: { Cookie } })).json()) as MyPieces
  return { card, owned }
}

const publish = async (
  data: Pick<CardPiece, "kind"> & Partial<CardPiece>,
): Promise<{ id: number; key: string }> =>
  payload.create({
    collection: "card-pieces",
    data: { name: "A piece", key: `piece-${randomUUID()}`, availability: "open", ...data },
    file: testFile(),
  })

const cardsOf = async (user: User) =>
  (await payload.find({ collection: "reader-cards", where: { user: { equals: user.id } } })).docs

const switchDesigner = (cardDesigner: boolean) =>
  payload.updateGlobal({
    slug: "site-settings",
    data: { experiments: { cardDesigner } },
    context: { disableRevalidate: true },
  })

beforeAll(async () => {
  payload = await getPayload()
  await payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso: true } },
    context: { disableRevalidate: true },
  })
  await switchDesigner(true)
})

describe("a reader's card", () => {
  it("is saved, changed and taken back, one for each reader, and goes with the account", async () => {
    const paper = await publish({ kind: "paper", tone: "light" })
    const seal = await publish({ kind: "mark", finish: "foil", size: 100 })
    const [reader, other] = [await createUser("editor"), await createUser("editor")]
    const { card } = await signIn(reader)
    const { card: othersCard } = await signIn(other)

    expect((await card()).body).toEqual({ design: null, pieces: {} })
    expect((await card("PUT", { paper: paper.key })).status).toBe(200)
    expect((await card("PUT", { paper: paper.key, marks: [seal.key] })).status).toBe(200)
    expect(await cardsOf(reader)).toHaveLength(1)
    const { design, pieces } = (await card()).body
    expect(design).toMatchObject({ paper: paper.key, marks: [seal.key] })
    expect(Object.keys(pieces).sort()).toEqual([paper.key, seal.key].sort())
    expect((await othersCard()).body.design).toBeNull()

    await othersCard("PUT", { paper: paper.key })
    expect((await card("DELETE")).body.design).toBeNull()
    expect(await cardsOf(reader)).toEqual([])

    await payload.delete({
      collection: "users",
      id: other.id,
      context: { disableRevalidate: true },
    })
    expect(await cardsOf(other)).toEqual([])
  })

  it("takes only pieces everyone can use, and drops one that's taken back", async () => {
    const paper = await publish({ kind: "paper", tone: "light" })
    const seal = await publish({ kind: "mark", finish: "foil", size: 100 })
    const { card } = await signIn(await createUser("editor"))
    const design = { paper: paper.key, marks: [seal.key] }

    for (const availability of ["unreleased", "reward", "sale"] as const) {
      const held = await publish({ kind: "trim", availability })
      expect((await card("PUT", { ...design, trim: held.key })).status).toBe(400)
    }
    expect((await card("PUT", design)).status).toBe(200)
    await payload.update({
      collection: "card-pieces",
      id: seal.id,
      data: { availability: "unreleased" },
    })
    expect((await card()).body.design).toMatchObject({ paper: paper.key, marks: [] })
  })

  it("takes a piece they've been given, until every one they were given is taken back", async () => {
    const paper = await publish({ kind: "paper", tone: "light" })
    const seal = await publish({ kind: "mark", finish: "foil", size: 100, availability: "reward" })
    const [reader, other] = [await createUser("editor"), await createUser("editor")]
    const { card, owned } = await signIn(reader)
    const { card: othersCard } = await signIn(other)
    const design = { paper: paper.key, marks: [seal.key] }
    const give = (source: "given" | "earned") =>
      payload.create({
        collection: "owned-pieces",
        data: { user: reader.id, piece: seal.id, source, note: "Private" },
      })
    const takeBack = (id: number) =>
      payload.update({
        collection: "owned-pieces",
        id,
        data: { revoked: true, revokedReason: "Test" },
      })

    expect((await card("PUT", design)).status).toBe(400)
    const given = await give("given")
    await expect(give("given")).rejects.toThrow()
    const earned = await give("earned")
    expect((await card("PUT", design)).status).toBe(200)
    expect((await othersCard("PUT", design)).status).toBe(400)
    const mine = await owned()
    expect(mine.owned).toEqual([
      { key: seal.key, source: "given", givenAt: given.givenAt, achievement: null },
    ])
    expect(Object.keys(mine.pieces)).toEqual([seal.key])

    await takeBack(given.id)
    expect((await card()).body.design?.marks).toEqual([seal.key])
    await takeBack(earned.id)
    expect((await card()).body.design?.marks).toEqual([])

    await expect(payload.delete({ collection: "card-pieces", id: seal.id })).rejects.toThrow(
      "Readers have this piece",
    )
    await payload.delete({
      collection: "users",
      id: reader.id,
      context: { disableRevalidate: true },
    })
    const left = await payload.count({
      collection: "owned-pieces",
      where: { piece: { equals: seal.id } },
    })
    expect(left.totalDocs).toBe(0)
  })

  it("only lets admins see who has which piece, and never gives out a pin", async () => {
    const pin = await publish({ kind: "pin" })
    const user = await createUser("editor")
    expect((await api("/owned-pieces")).status).toBe(403)
    for (const role of ["editor", "admin"] as const) {
      const as = { overrideAccess: false, user: await createUser(role) }
      const list = payload.find({ collection: "owned-pieces", ...as })
      if (role === "editor") await expect(list).rejects.toThrow()
      else await expect(list).resolves.toBeTruthy()
    }
    await expect(
      payload.create({
        collection: "owned-pieces",
        data: { user: user.id, piece: pin.id, source: "given" },
      }),
    ).rejects.toThrow()
  })

  it("can't be reached through the collection, or while it's switched off", async () => {
    expect((await api("/reader-cards")).status).toBe(403)
    const { card } = await signIn(await createUser("admin"))
    await switchDesigner(false)
    expect((await card()).status).toBe(404)
    await switchDesigner(true)
  })
})

describe("a piece that isn't out yet", () => {
  it("is hidden from readers, unless it's a pin", async () => {
    const hidden = await publish({ kind: "trim", availability: "unreleased" })
    const pin = await publish({ kind: "pin", availability: "unreleased" })
    const find = async (user?: User) =>
      (
        await payload.find({
          collection: "card-pieces",
          where: { key: { in: [hidden.key, pin.key] } },
          overrideAccess: false,
          user: user && { ...user, collection: "users" },
        })
      ).docs.map(({ key }) => key)
    expect(await find()).toEqual([pin.key])
    expect((await find(await createUser("editor"))).sort()).toEqual([hidden.key, pin.key].sort())
  })
})
