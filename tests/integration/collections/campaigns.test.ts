import { createLocalReq, type Payload } from "payload"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { Campaign, User } from "@/payload-types"

import { createUser, getPayload } from "../helpers/testUsers"

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (read: unknown) => read,
}))
const purgeEdgeCache = vi.hoisted(() => vi.fn())
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache }))

const { getCampaigns } = await import("@/data/campaigns")

const popup: Campaign["popup"] = { sections: ["articles"], delay: 5, cooldown: 30 }

describe("campaigns", () => {
  let payload: Payload
  let editor: User

  beforeAll(async () => {
    payload = await getPayload()
    editor = await createUser("editor")
  })
  beforeEach(async () => {
    await payload.delete({ collection: "campaigns", where: {} })
    purgeEdgeCache.mockClear()
  })

  const create = (data: Partial<Campaign> = {}) =>
    payload.create({
      collection: "campaigns",
      data: {
        name: "Newsletter",
        shows: "newsletter",
        audience: "signedOut",
        popup,
        _status: "published",
        ...data,
      },
      user: editor,
      overrideAccess: false,
    })

  it("can open nowhere, for Campaign blocks alone", async () => {
    await create({ popup: { ...popup, sections: [] } })
    expect(await getCampaigns()).toEqual([expect.objectContaining({ sections: [] })])
  })

  it("run once published, until they're unpublished, in the editors' order", async () => {
    const first = await create()
    const second = await create({ audience: "signedIn" })
    await create({ _status: "draft" })
    expect((await getCampaigns()).map(({ id }) => id)).toEqual([first.id, second.id])

    await payload.update({
      collection: "campaigns",
      id: first.id,
      data: { _status: "draft" },
      user: editor,
      overrideAccess: false,
    })
    expect((await getCampaigns()).map(({ id }) => id)).toEqual([second.id])
  })

  it("keep what readers see while an editor drafts a change", async () => {
    const { id } = await create()
    purgeEdgeCache.mockClear()
    await payload.update({
      collection: "campaigns",
      id,
      data: { audience: "everyone" },
      draft: true,
      autosave: true,
    })
    expect(await getCampaigns()).toEqual([expect.objectContaining({ id, audience: "signedOut" })])
    expect(purgeEdgeCache).not.toHaveBeenCalled()
  })

  it("go in the order an editor drags them to, even one with unpublished changes", async () => {
    const first = await create()
    const second = await create()
    await payload.update({
      collection: "campaigns",
      id: second.id,
      data: { name: "Renamed" },
      draft: true,
      autosave: true,
    })
    const reorder = payload.config.endpoints.find(({ path }) => path === "/reorder")!
    const req = await createLocalReq({ user: { ...editor, collection: "users" } }, payload)
    req.json = async () => ({
      collectionSlug: "campaigns",
      docsToMove: [second.id],
      newKeyWillBe: "less",
      orderableFieldName: "_order",
      target: { id: first.id, key: first._order },
    })
    purgeEdgeCache.mockClear()
    expect((await reorder.handler(req)).status).toBe(200)

    expect((await getCampaigns()).map(({ id }) => id)).toEqual([second.id, first.id])
    expect(purgeEdgeCache).toHaveBeenCalled()
  })

  it.each(["message", "card"] as const)("can't publish a %s without its words", async (shows) => {
    await expect(create({ shows })).rejects.toThrow(/Heading/)
    await expect(
      create({
        shows,
        message: { heading: "Hi", button: { type: "custom", url: "/x" } },
      }),
    ).rejects.toThrow(/Label/)
    await expect(
      create({
        shows,
        message: { heading: "Hi", button: { type: "custom", url: "/x", label: "Go" } },
      }),
    ).resolves.toMatchObject({ shows })
  })

  it("are for editors only, drafts and names included", async () => {
    await create()
    const writer = await createUser("writer")
    for (const user of [writer, undefined]) {
      await expect(
        payload.find({ collection: "campaigns", user, overrideAccess: false }),
      ).rejects.toThrow()
      await expect(
        payload.create({
          collection: "campaigns",
          data: { name: "Mine", shows: "newsletter", audience: "everyone", popup },
          user,
          overrideAccess: false,
        }),
      ).rejects.toThrow()
    }
  })
})
