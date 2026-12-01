import type { Topic } from "@/payload-types"
import { describe, expect, it } from "vitest"

import { dropInheritedAside } from "../dropInheritedAside"

const run = (data: Partial<Topic>) =>
  dropInheritedAside({ data } as Parameters<typeof dropInheritedAside>[0])

const panels = [{ blockType: "panel" as const, source: "mostRead" as const }]

describe("saving a topic's aside", () => {
  it("drops its own panels when it goes back to the Topics page's", () => {
    expect(run({ customAside: false, aside: panels })).toMatchObject({ aside: [] })
  })

  it("keeps them while it's customized", () => {
    expect(run({ customAside: true, aside: panels })).toMatchObject({ aside: panels })
  })

  it("leaves a save that doesn't touch the switch alone", () => {
    expect(run({ name: "Courts" })).toEqual({ name: "Courts" })
  })
})
