import type { UIFieldServerProps } from "payload"
import type { ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

vi.mock("../ArticleFlagPanel", () => ({ ArticleFlagPanel: () => null }))
const { ArticleFlagField } = await import("../ArticleFlagField")

const saved = {
  id: 9,
  reasons: ["hero"],
  note: "Dull",
  createdAt: "2026-12-27T12:00:00.000Z",
  flaggedBy: { id: 2, name: "Sam" },
}

const field = (role: string, { on = true, id = 5 as number | undefined, docs = [saved] } = {}) => {
  const payload = {
    findGlobal: vi.fn(async () => ({ experiments: { articleFlags: on } })),
    find: vi.fn(async () => ({ docs })),
  }
  const req = { payload, user: { id: 1, roles: [role] } }
  return ArticleFlagField({ id, req } as unknown as UIFieldServerProps) as Promise<ReactElement<{
    articleId: number
    initialFlag: object | null
  }> | null>
}

describe("ArticleFlagField", () => {
  it("gives an editor the open flag with who raised it", async () => {
    expect((await field("editor"))?.props).toEqual({
      articleId: 5,
      initialFlag: { ...saved, flaggedBy: "Sam" },
    })
  })

  it("gives an editor the empty form when nothing is open", async () => {
    expect((await field("editor", { docs: [] }))?.props.initialFlag).toBeNull()
  })

  it.each([
    ["a writer", "writer", {}],
    ["an editor with the experiment off", "editor", { on: false }],
    ["an article not saved yet", "editor", { id: undefined }],
  ])("shows nothing for %s", async (_name, role, options) => {
    // `undefined` falls back to the default id, so an unsaved article is asked for by hand.
    if ("id" in options) {
      expect(await ArticleFlagField({ req: {} } as unknown as UIFieldServerProps)).toBeNull()
      return
    }
    expect(await field(role, options)).toBeNull()
  })
})
