import { describe, expect, it } from "vitest"

import { cardBackgroundsFor, OPEN_CARD_BACKGROUNDS } from "../cardBackground"

describe("the backgrounds a reader can pick", () => {
  it("are only the open ones until they're given a card", () => {
    expect(cardBackgroundsFor({})).toEqual([...OPEN_CARD_BACKGROUNDS])
    expect(cardBackgroundsFor({ specialCards: null })).not.toContain("engraved")
  })

  it("include a special card once they're given it, and no other one", () => {
    expect(cardBackgroundsFor({ specialCards: ["engraved"] })).toEqual([
      ...OPEN_CARD_BACKGROUNDS,
      "engraved",
    ])
  })
})
