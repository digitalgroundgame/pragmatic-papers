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
  flaggedBy: { id: 2, name: "Sam Poe", roles: ["editor"], avatarUrl: "/sam.webp" },
  status: "open",
  waitingOn: "editor",
  fixedAt: null,
  messages: [
    {
      kind: "ready",
      body: "Done",
      at: "2026-12-28T12:00:00.000Z",
      by: { id: 7, name: "Pat Lee", roles: ["writer"] },
    },
  ],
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
    findByID: vi.fn(async ({ collection }: { collection: string }) =>
      collection === "users"
        ? { id: 1, name: "Val", roles: [role] }
        : { title: "Big news", authors, createdBy: 8 },
    ),
  }
  const req = { payload, user: { id: 1, roles: [role] } }
  return ArticleFlagField({
    id,
    data: { deletedAt },
    req,
  } as unknown as UIFieldServerProps) as Promise<ReactElement<{
    articleId: number
    canManage: boolean
    initialFlags: object[]
  }> | null>
}

describe("ArticleFlagField", () => {
  it("gives an editor its flags with who raised each and who answered", async () => {
    expect((await field("editor"))?.props).toEqual({
      articleId: 5,
      canManage: true,
      viewer: expect.objectContaining({ name: "Val" }),
      initialFlags: [
        {
          ...saved,
          flaggedBy: {
            name: "Sam Poe",
            initials: "SP",
            avatarUrl: "/sam.webp",
            role: { key: "editor", label: "Editor", edits: true },
          },
          messages: [
            {
              ...saved.messages[0],
              by: {
                name: "Pat Lee",
                initials: "PL",
                avatarUrl: null,
                role: { key: "writer", label: "Staff writer", edits: false },
              },
            },
          ],
        },
      ],
    })
  })

  it("gives an editor the empty form when nothing is open", async () => {
    expect((await field("editor", { docs: [] }))?.props.initialFlags).toEqual([])
  })

  it("shows its writer the flag, with no way to close it", async () => {
    expect((await field("writer", { authors: [1] }))?.props).toMatchObject({
      canManage: false,
      initialFlags: [{ note: "Dull" }],
    })
  })

  it("gives its writer the form to ask for help when nothing is open", async () => {
    expect((await field("writer", { authors: [1], docs: [] }))?.props).toMatchObject({
      canManage: false,
      initialFlags: [],
    })
  })

  it.each([
    ["a writer who isn't on the article", "writer", {}],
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
