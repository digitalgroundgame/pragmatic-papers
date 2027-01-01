import { beforeEach, describe, expect, it, vi } from "vitest"

const find = vi.hoisted(() => vi.fn())
vi.mock("@/data/payload", () => ({ getPayloadClient: async () => ({ find }) }))
const unstableCache = vi.hoisted(() => vi.fn((read: () => unknown) => read))
vi.mock("next/cache", () => ({ unstable_cache: unstableCache }))

import type { Campaign } from "@/payload-types"

import { getCampaigns } from "../campaigns"

const newsletter = {
  id: 1,
  name: "Private name",
  shows: "newsletter",
  audience: "signedOut",
  popup: { sections: ["home"], delay: 5, cooldown: 30 },
} as Campaign

const message = (button: unknown): Campaign =>
  ({
    ...newsletter,
    id: 2,
    shows: "message",
    message: { heading: "Read this", text: "It's new.", button },
  }) as Campaign

const page = (_status: string) => ({
  type: "reference",
  label: "Read",
  reference: { relationTo: "pages", value: { slug: "about", _status } },
})

beforeEach(() => {
  find.mockReset()
})

describe("getCampaigns", () => {
  it("reads only published campaigns, in the admin list's order, under the tag saves clear", async () => {
    const second = { ...newsletter, id: 9 }
    find.mockImplementation(async ({ draft }: { draft?: boolean }) => ({
      docs: draft ? [second, { id: 5 }, newsletter] : [newsletter, second],
    }))
    expect((await getCampaigns()).map(({ id }) => id)).toEqual([9, 1])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { _status: { equals: "published" } } }),
    )
    expect(unstableCache).toHaveBeenCalledWith(expect.any(Function), ["campaigns"], {
      tags: ["campaigns"],
    })
  })

  it("keeps the campaign's name off the page", async () => {
    find.mockResolvedValue({ docs: [newsletter] })
    expect(await getCampaigns()).toEqual([
      {
        id: 1,
        shows: "newsletter",
        audience: "signedOut",
        sections: ["home"],
        delaySeconds: 5,
        cooldownDays: 30,
      },
    ])
  })

  it("shows a card only to signed-in readers, whatever audience was picked before", async () => {
    const card = { ...message(page("published")), shows: "card", audience: "everyone" }
    find.mockResolvedValue({ docs: [card] })
    expect(await getCampaigns()).toEqual([
      expect.objectContaining({
        shows: "card",
        audience: "signedIn",
        message: expect.objectContaining({ heading: "Read this" }),
      }),
    ])
  })

  it("links a message's button, and drops a message whose button leads nowhere", async () => {
    find.mockResolvedValue({
      docs: [
        message(page("published")),
        message(page("draft")),
        message({ type: "custom", url: "/x" }),
      ],
    })
    expect((await getCampaigns()).map((campaign) => campaign.message)).toEqual([
      {
        heading: "Read this",
        text: "It's new.",
        button: { label: "Read", href: "/about", newTab: false },
      },
    ])
  })
})
