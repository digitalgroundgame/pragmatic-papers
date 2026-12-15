import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { profileImageURL, storeProfileImageURL } from "../profileImages"

const UPDATED = "2026-12-01T00:00:00.000Z"
const media = (id: number, square: string | null = `/api/media/file/${id}-square.webp`) => ({
  id,
  url: `/api/media/file/${id}.webp`,
  updatedAt: UPDATED,
  sizes: { square: { url: square } },
})

function store(data: Partial<User>, originalDoc?: Partial<User>, found: object | null = media(10)) {
  const findByID = vi.fn(async (_args: object) => found)
  const req = { payload: { findByID } } as unknown as PayloadRequest
  const run = storeProfileImageURL({
    data,
    originalDoc,
    req,
    operation: originalDoc ? "update" : "create",
  } as unknown as Parameters<typeof storeProfileImageURL>[0])
  return { findByID, result: run as Promise<Partial<User>> }
}

describe("profileImageURL", () => {
  it("prefers the square crop, then the image itself", () => {
    expect(profileImageURL(media(1) as never)).toContain("/api/media/file/1-square.webp")
    expect(profileImageURL(media(2, null) as never)).toContain("/api/media/file/2.webp")
  })

  it("is null for an unresolved or missing image", () => {
    expect(profileImageURL(5)).toBeNull()
    expect(profileImageURL(null)).toBeNull()
  })
})

describe("storeProfileImageURL", () => {
  it("stores the new image's URL when the image changes", async () => {
    const { findByID, result } = store({ profileImage: 10 }, { profileImage: 9 })
    expect((await result).avatarUrl).toContain("10-square.webp")
    expect(findByID.mock.calls[0]![0]).toMatchObject({ collection: "media", id: 10 })
  })

  it("reads nothing when the image and its URL are already there", async () => {
    const { findByID, result } = store(
      { name: "Ada" },
      { profileImage: 10, avatarUrl: "/stored.webp" },
    )
    expect(await result).toEqual({ name: "Ada" })
    expect(findByID).not.toHaveBeenCalled()
  })

  it("fills in the URL for a user who has an image but none stored", async () => {
    const { result } = store({ name: "Ada" }, { profileImage: 10, avatarUrl: null })
    expect((await result).avatarUrl).toContain("10-square.webp")
  })

  it("leaves a linked account's picture alone for a user with no profile image", async () => {
    const { findByID, result } = store(
      { name: "Ada" },
      { profileImage: null, avatarUrl: "https://cdn.discordapp.com/a.png" },
    )
    expect(await result).toEqual({ name: "Ada" })
    expect(findByID).not.toHaveBeenCalled()
  })

  it("clears the URL when the image is removed or gone", async () => {
    const removed = store({ profileImage: null }, { profileImage: 10, avatarUrl: "/x" })
    expect((await removed.result).avatarUrl).toBeNull()
    expect(removed.findByID).not.toHaveBeenCalled()

    const gone = store({ profileImage: 11 }, { profileImage: 10 }, null)
    expect((await gone.result).avatarUrl).toBeNull()
  })
})
