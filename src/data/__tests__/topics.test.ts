import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Media } from "@/payload-types"

const { query, find } = vi.hoisted(() => ({ query: vi.fn(), find: vi.fn() }))

/** The query's SQL text, as Drizzle builds it. */
const textOf = (call: number): string =>
  (query.mock.calls[call]![0] as { queryChunks: { value?: string[] }[] }).queryChunks
    .flatMap((chunk) => chunk.value ?? [])
    .join("")

vi.mock("@/data/payload", () => ({
  getPayloadClient: async () => ({ db: { drizzle: { execute: query } }, find }),
}))

import { articleCountsByTopic, topicCovers } from "../topics"

const media = (id: number): Media => ({ id, url: `/media/${id}.jpg` }) as Media

beforeEach(() => {
  query.mockReset()
  find.mockReset()
})

describe("articleCountsByTopic", () => {
  it("maps topic ids to their published article counts", async () => {
    query.mockResolvedValue({
      rows: [
        { id: 1, count: 4 },
        { id: 2, count: 1 },
      ],
    })
    expect(await articleCountsByTopic()).toEqual(
      new Map([
        [1, 4],
        [2, 1],
      ]),
    )
    expect(textOf(0)).toContain("_status = 'published'")
  })
})

describe("topicCovers", () => {
  it("is empty without pictures, and asks Payload nothing", async () => {
    query.mockResolvedValue({ rows: [] })
    expect(await topicCovers()).toEqual(new Map())
    expect(find).not.toHaveBeenCalled()
  })

  it("maps each topic to its newest article's picture, skipping missing media", async () => {
    query.mockResolvedValue({
      rows: [
        { topic: 1, media: 7 },
        { topic: 2, media: 8 },
      ],
    })
    find.mockResolvedValue({ docs: [media(7)] })
    const covers = await topicCovers()
    expect([...covers.keys()]).toEqual([1])
    expect(covers.get(1)?.id).toBe(7)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "media", where: { id: { in: [7, 8] } } }),
    )
  })
})
