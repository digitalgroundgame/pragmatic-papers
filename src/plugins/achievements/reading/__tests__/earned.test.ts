import { describe, expect, it } from "vitest"

import { type ArticleRead, earnedByReading } from "../earned"

const read = (article: string, readAt: string, listenedAt: string | null = null): ArticleRead => ({
  article,
  readAt,
  listenedAt,
})
const facts = (
  groups: string[][] = [],
  topics: Record<string, string[]> = {},
): Parameters<typeof earnedByReading>[2] => ({
  groups,
  topicsOf: new Map(Object.entries(topics)),
})

describe("earnedByReading", () => {
  it("dates First article and First listen by the earliest", () => {
    const reads = [
      read("2", "2026-12-03", "2026-12-05"),
      read("1", "2026-12-01"),
      read("3", "2026-12-02", "2026-12-04"),
    ]
    expect(earnedByReading("firstArticle", reads, facts())).toBe("2026-12-01")
    expect(earnedByReading("firstListen", reads, facts())).toBe("2026-12-04")
    expect(earnedByReading("firstListen", [read("1", "2026-12-01")], facts())).toBeNull()
  })

  it("dates First volume by the last article of the first one finished", () => {
    const groups = [["1", "2"], ["3", "4"], ["5"]]
    const reads = [read("1", "2026-12-01"), read("3", "2026-12-02"), read("4", "2026-12-03")]
    expect(earnedByReading("firstVolume", reads, facts(groups))).toBe("2026-12-03")
    expect(earnedByReading("firstVolume", reads.slice(0, 2), facts(groups))).toBeNull()
  })

  it("counts each topic once, and dates it by the article that made five", () => {
    const topics = { "1": ["a", "b"], "2": ["b", "c"], "3": ["d"], "4": ["e"], "5": ["f"] }
    const reads = ["5", "4", "3", "2", "1"].map((id) => read(id, `2026-12-0${id}`))
    expect(earnedByReading("fiveTopics", reads, facts([], topics))).toBe("2026-12-04")
    expect(earnedByReading("fiveTopics", reads.slice(2), facts([], topics))).toBeNull()
  })

  it("knows nothing of other rules", () => {
    expect(earnedByReading("manual", [read("1", "2026-12-01")], facts())).toBeNull()
  })
})
