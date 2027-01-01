import type { PayloadRequest } from "payload"
import { beforeEach, expect, it, vi } from "vitest"

import { findCardPieces } from "@/components/Account/findCardPieces"

import { rewardsOf } from "../rewardsOf"

vi.mock("@/components/Account/findCardPieces", () => ({ findCardPieces: vi.fn() }))

const experiments = { cardDesigner: true }
const find = vi.fn()
const req = {
  payload: { find, findGlobal: async () => ({ experiments }) },
} as unknown as PayloadRequest

const piece = (name: string) =>
  ({ a: { kind: "mark", name, image: { src: "/a.webp", width: 1, height: 1 } } }) as const

beforeEach(() => {
  vi.clearAllMocks()
  experiments.cardDesigner = true
  find.mockResolvedValue({
    docs: [
      { id: 1, gives: [9] },
      { id: 2, gives: [] },
    ],
  })
})

it.each([
  ["Stamp: First edition", "First edition stamp"],
  ["Stamp: The courts", "courts stamp"],
  ["Ink: First comment", "First comment ink stamp"],
  ["Embossed seal", "Embossed seal"],
])("names %s as a sentence does, for the achievements that give one", async (name, said) => {
  vi.mocked(findCardPieces).mockResolvedValue(piece(name))
  expect(await rewardsOf([1, 2], req)).toEqual(new Map([["1", { name: said, image: "/a.webp" }]]))
})

it("keeps back pieces that aren't out yet", async () => {
  vi.mocked(findCardPieces).mockResolvedValue({})
  expect((await rewardsOf([1], req)).size).toBe(0)
  const where = vi.mocked(findCardPieces).mock.calls[0]![1]
  expect(where.and).toContainEqual({ availability: { not_equals: "unreleased" } })
})

it("gives nothing away while readers have no cards", async () => {
  experiments.cardDesigner = false
  expect((await rewardsOf([1], req)).size).toBe(0)
  expect(find).not.toHaveBeenCalled()
})
