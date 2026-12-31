import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/hooks/revalidateForReaders", () => ({ revalidateForReaders: vi.fn() }))

import { revalidateForReaders } from "@/hooks/revalidateForReaders"

import { revalidateCards, revalidateCardsDelete } from "../revalidateCards"

const logger = {}
const args = (context = {}) =>
  ({ doc: { key: "gold-seal" }, req: { payload: { logger }, context } }) as never

describe.each([
  ["saved", revalidateCards],
  ["deleted", revalidateCardsDelete],
])("a %s card piece", (_, hook) => {
  beforeEach(() => vi.mocked(revalidateForReaders).mockClear())

  it("refreshes the account page", () => {
    void hook(args())
    expect(revalidateForReaders).toHaveBeenCalledExactlyOnceWith(
      logger,
      expect.stringContaining("gold-seal"),
      { paths: ["/account"] },
    )
  })

  it("leaves it alone when a script says so", () => {
    void hook(args({ disableRevalidate: true }))
    expect(revalidateForReaders).not.toHaveBeenCalled()
  })
})
