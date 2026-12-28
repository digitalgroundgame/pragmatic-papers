import { CheckboxField } from "@payloadcms/ui"
import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import { allowLikesField, allowsLikes } from "../allowLikes"
import { AllowLikesField } from "../components/AllowLikesField"
import * as rsc from "../exports/rsc"
import type { ResolvedLikesConfig } from "../types"

vi.mock("@payloadcms/ui", () => ({ CheckboxField: () => null }))

const payload = {} as Payload
const props = {
  clientField: { name: "allowLikes", type: "checkbox" },
  path: "allowLikes",
  payload,
  permissions: true,
  readOnly: false,
  schemaPath: "articles.allowLikes",
} as unknown as Omit<Parameters<typeof AllowLikesField>[0], "enabled">

describe("AllowLikesField", () => {
  it("renders nothing while likes are switched off", async () => {
    const enabled = vi.fn(async () => false)
    expect(await AllowLikesField({ ...props, enabled })).toBeNull()
    expect(enabled).toHaveBeenCalledWith(payload)
  })

  it("renders Payload's own checkbox while they're on", async () => {
    const element = await AllowLikesField({ ...props, enabled: async () => true })
    expect(element?.type).toBe(CheckboxField)
    expect(element?.props).toMatchObject({ field: props.clientField, path: "allowLikes" })
  })

  it("is the field's component, asking the plugin's own switch", () => {
    const enabled = async () => true
    const field = allowLikesField({ enabled } as unknown as ResolvedLikesConfig)
    expect(field.admin?.components?.Field).toEqual({
      path: "@/plugins/likes/exports/rsc#AllowLikesField",
      serverProps: { enabled },
    })
    expect(rsc.AllowLikesField).toBe(AllowLikesField)
  })
})

describe("allowsLikes", () => {
  it("is true unless someone turned them off", () => {
    expect(allowsLikes({ allowLikes: false })).toBe(false)
    expect(allowsLikes({ allowLikes: true })).toBe(true)
    expect(allowsLikes({ allowLikes: null })).toBe(true)
    expect(allowsLikes({})).toBe(true)
  })
})
