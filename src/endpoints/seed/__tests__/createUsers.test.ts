import { describe, expect, it, vi } from "vitest"

import type { Media } from "@/payload-types"
import { DEMO_AVATARS } from "@/endpoints/seed/demoAvatars"

import { createUsers } from "../users"

const mockCreate = vi.fn()
const mockWarn = vi.fn()

const mockPayload = {
  create: mockCreate,
  logger: { warn: mockWarn },
} as never

describe("createUsers", () => {
  it("disables per-user revalidation and the Gravatar lookup on every create", async () => {
    mockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))

    const { writers } = await createUsers(mockPayload)

    expect(mockCreate).toHaveBeenCalledTimes(writers.length + 5)
    for (const [options] of mockCreate.mock.calls) {
      expect(options).toEqual(
        expect.objectContaining({ context: { disableRevalidate: true, skipGravatar: true } }),
      )
    }
  })

  it("gives every account a drawn avatar, and the reader the owl no one else has", async () => {
    mockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))
    const avatars = Object.fromEntries(
      DEMO_AVATARS.map((name, index) => [name, { id: index + 1 } as Media]),
    )

    const { admin, chiefEditor, editor, narrator, writers, member } = await createUsers(
      mockPayload,
      avatars,
    )

    const staff = [admin, chiefEditor, editor, narrator, ...writers].map((u) => u.profileImage)
    expect(member.profileImage).toBe(avatars.owl!.id)
    expect(staff.every((id) => typeof id === "number")).toBe(true)
    expect(staff).not.toContain(avatars.owl!.id)
    // The byline of the four-author example shows different faces.
    expect(new Set(writers.slice(0, 4).map((u) => u.profileImage)).size).toBe(4)
  })

  it("leaves accounts without a picture when there are none to give", async () => {
    mockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))

    const { member, writers } = await createUsers(mockPayload)

    expect([member, ...writers].every((u) => u.profileImage === undefined)).toBe(true)
  })
})
