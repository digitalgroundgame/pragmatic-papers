import { describe, expect, it } from "vitest"

import { CallToAction } from "@/blocks/CallToAction/config"
import { Content } from "@/blocks/Content/config"

import { withRowLabel } from "../withRowLabel"

describe("withRowLabel", () => {
  it("names the row after the block and keeps the rest of its admin config", () => {
    const { admin } = withRowLabel(CallToAction)
    expect(admin?.components?.Label).toMatchObject({ clientProps: { name: "Call to Action" } })
    expect(admin?.images).toEqual(CallToAction.admin?.images)
  })

  it("names a block that sets no labels as Payload would", () => {
    expect(withRowLabel(Content).admin?.components?.Label).toMatchObject({
      clientProps: { name: "Content" },
    })
  })

  it("leaves the block that rich text uses alone", () => {
    withRowLabel(CallToAction)
    expect(CallToAction.admin?.components?.Label).toBeUndefined()
  })
})
