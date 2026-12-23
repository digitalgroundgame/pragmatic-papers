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

const field = (
  role: string,
  {
    on = true,
    id = 5 as number | undefined,
    docs = [saved],
    authors = [7],
    deletedAt = null as string | null,
  } = {},
) => {
  const payload = {
    findGlobal: vi.fn(async () => ({ experiments: { articleFlags: on } })),
    find: vi.fn(async () => ({ docs })),
    findByID: vi.fn(async () => ({ title: "Big news", authors, createdBy: 8 })),
  }
  const req = { payload, user: { id: 1, roles: [role] } }
  return ArticleFlagField({
    id,
    data: { deletedAt },
    req,
  } as unknown as UIFieldServerProps) as Promise<ReactElement<{
    articleId: number
    canManage: boolean
    initialFlag: object | null
  }> | null>
}

describe("ArticleFlagField", () => {
  it("gives an editor the open flag with who raised it", async () => {
    expect((await field("editor"))?.props).toEqual({
      articleId: 5,
      canManage: true,
      initialFlag: { ...saved, flaggedBy: "Sam" },
    })
  })

  it("gives an editor the empty form when nothing is open", async () => {
    expect((await field("editor", { docs: [] }))?.props.initialFlag).toBeNull()
  })

  it("shows its writer the flag, with no way to close it", async () => {
    expect((await field("writer", { authors: [1] }))?.props).toMatchObject({
      canManage: false,
      initialFlag: { note: "Dull" },
    })
  })

  it.each([
    ["a writer who isn't on the article", "writer", {}],
    ["its writer when nothing is open", "writer", { authors: [1], docs: [] }],
    ["its author who left the staff", "member", { authors: [1] }],
    ["an editor with the experiment off", "editor", { on: false }],
    ["its writer on a trashed article", "writer", { authors: [1], deletedAt: "2026-12-27" }],
    ["an editor on a trashed article", "editor", { deletedAt: "2026-12-27" }],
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
