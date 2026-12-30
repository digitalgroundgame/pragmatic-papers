import { describe, expect, it } from "vitest"

import { whipCountData } from "@/stories/fixtures/whipCount"

import { countdownLine, daysUntilVote } from "../countdownLine"

const now = new Date("2026-11-14T17:00:00Z")
const voting = { ...whipCountData, voteAt: "2026-12-01T09:30:00-05:00" }

describe("the countdown to the vote", () => {
  it("counts the days to the vote, a part day as one, and stops at the vote", () => {
    expect(daysUntilVote(whipCountData, now)).toBeNull()
    expect(countdownLine(whipCountData, now)).toBeNull()
    expect(daysUntilVote(voting, now)).toBe(17)
    expect(countdownLine(voting, now)).toBe("17 days to the vote")
    expect(countdownLine(voting, new Date("2026-11-30T20:00:00Z"))).toBe("1 day to the vote")
    expect(countdownLine(voting, new Date("2026-12-01T14:00:00Z"))).toBe("1 day to the vote")
    expect(daysUntilVote(voting, new Date("2026-12-01T15:00:00Z"))).toBe(0)
    expect(countdownLine(voting, new Date("2026-12-01T15:00:00Z"))).toBeNull()
    expect(countdownLine(voting, new Date("2026-12-05T00:00:00Z"))).toBeNull()
  })
})
