// @vitest-environment node
import { describe, expect, it } from "vitest"

import { userFixture } from "@/stories/fixtures/docs"

import { defaultEditorInChief } from "../defaultEditorInChief"

describe("defaultEditorInChief", () => {
  it("picks a chief editor who starts the volume", () => {
    expect(defaultEditorInChief({ user: userFixture({ id: 7, roles: ["chief-editor"] }) })).toBe(7)
  })

  it("leaves it empty for anyone else", () => {
    expect(defaultEditorInChief({ user: userFixture({ roles: ["editor"] }) })).toBeUndefined()
    expect(defaultEditorInChief({ user: null })).toBeUndefined()
  })
})
