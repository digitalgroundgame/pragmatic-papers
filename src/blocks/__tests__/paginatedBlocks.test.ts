import { describe, expect, it } from "vitest"

import { hasPaginatedBlock } from "../paginatedBlocks"

describe("hasPaginatedBlock", () => {
  it("finds a list that runs over several pages", () => {
    expect(hasPaginatedBlock([{ blockType: "content" }, { blockType: "volumeView" }])).toBe(true)
    expect(hasPaginatedBlock([{ blockType: "topicsList" }])).toBe(true)
  })

  it("finds none on a page without one", () => {
    expect(hasPaginatedBlock([{ blockType: "content" }, { blockType: "mediaBlock" }])).toBe(false)
    expect(hasPaginatedBlock([])).toBe(false)
    expect(hasPaginatedBlock(null)).toBe(false)
    expect(hasPaginatedBlock(undefined)).toBe(false)
  })
})
