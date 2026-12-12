import { SelectField } from "@payloadcms/ui"
import type { Payload, SelectFieldServerProps } from "payload"
import { describe, expect, it, vi } from "vitest"

import { commentingField } from "../commenting"
import { CommentingField } from "../components/CommentingField"
import * as rsc from "../exports/rsc"
import type { ResolvedCommentsConfig } from "../types"

vi.mock("@payloadcms/ui", () => ({ SelectField: () => null }))

const payload = {} as Payload
const props = {
  clientField: { name: "commenting", type: "select", options: [] },
  path: "commenting",
  payload,
  permissions: true,
  readOnly: false,
  schemaPath: "articles.commenting",
} as unknown as Pick<
  SelectFieldServerProps,
  "clientField" | "path" | "payload" | "permissions" | "readOnly" | "schemaPath"
>

describe("CommentingField", () => {
  it("renders nothing while comments are switched off", async () => {
    const enabled = vi.fn(async () => false)
    expect(await CommentingField({ ...props, enabled })).toBeNull()
    expect(enabled).toHaveBeenCalledWith({ payload })
  })

  it("renders Payload's own select while they're on, with the field Payload hands it", async () => {
    const element = await CommentingField({ ...props, enabled: async () => true })

    expect(element?.type).toBe(SelectField)
    expect(element?.props).toEqual({
      field: props.clientField,
      path: "commenting",
      permissions: true,
      readOnly: false,
      schemaPath: "articles.commenting",
    })
  })
})

describe("commentingField's component", () => {
  const enabled = vi.fn(async () => true)
  const field = commentingField({ enabled } as unknown as ResolvedCommentsConfig)
  const component = field.admin?.components?.Field as {
    path: string
    serverProps: { enabled: unknown }
  }

  it("is CommentingField, asking the plugin's own switch", () => {
    expect(component.path).toBe("@/plugins/comments/exports/rsc#CommentingField")
    expect(component.serverProps.enabled).toBe(enabled)
    expect(rsc.CommentingField).toBe(CommentingField)
  })

  it("hides the field without a condition, so its value is kept and saved as it was", () => {
    // A failing `condition` would leave the value out of the form's data on save.
    expect(field.admin?.condition).toBeUndefined()
    expect(field.admin).not.toHaveProperty("hidden")
    expect(field.admin).not.toHaveProperty("disabled")
  })
})
