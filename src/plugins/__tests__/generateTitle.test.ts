import type { Article, Interactive, Page, Topic, Volume } from "@/payload-types"
import { describe, expect, it } from "vitest"
import { generateTitle } from "../index"

type Args = Parameters<typeof generateTitle>[0]
type Doc = Volume | Article | Page | Topic | Interactive

const titleOf = (doc: Partial<Doc>, siteName?: string) =>
  generateTitle({
    doc,
    req: { payload: { findGlobal: async () => ({ general: { siteName } }) } },
  } as unknown as Args)

describe("generateTitle for volumes", () => {
  it("titles a numbered volume by its number and title", async () => {
    expect(await titleOf({ volumeNumber: 56, slug: "56", title: "Blue Tsunami" })).toBe(
      "Volume LVI: Blue Tsunami | The Pragmatic Papers",
    )
  })

  it("titles a special edition, which has no number", async () => {
    expect(
      await titleOf({
        volumeNumber: null,
        slug: "information-warfare",
        title: "Information Warfare",
      }),
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })

  it("falls back to the site name for a volume with neither", async () => {
    expect(await titleOf({ volumeNumber: null, slug: "1", title: "x" })).toBe(
      "The Pragmatic Papers",
    )
  })
})

describe("generateTitle on a renamed site", () => {
  it.each([
    [{ title: "The Case", slug: "the-case" }, "The Case | The Daily Pragmatist"],
    [{ name: "Economics" }, "Economics | The Daily Pragmatist"],
    [
      { volumeNumber: 56, title: "Blue Tsunami" },
      "Volume LVI: Blue Tsunami | The Daily Pragmatist",
    ],
    [{}, "The Daily Pragmatist"],
  ])("%o", async (doc, expected) => {
    expect(await titleOf(doc, "The Daily Pragmatist")).toBe(expected)
  })
})
