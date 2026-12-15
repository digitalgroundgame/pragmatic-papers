import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import { profileImagesFor, profileImageURL } from "../profileImages"

const UPDATED = "2026-12-01T00:00:00.000Z"
const media = (id: number, square: string | null = `/api/media/file/${id}-square.webp`) => ({
  id,
  url: `/api/media/file/${id}.webp`,
  updatedAt: UPDATED,
  sizes: { square: { url: square } },
})

const reqWith = (docs: object[]) => {
  const find = vi.fn(async (_args: object) => ({ docs }))
  return { find, req: { payload: { find } } as unknown as Pick<PayloadRequest, "payload"> }
}

describe("profileImageURL", () => {
  it("prefers the square crop, then the image itself", () => {
    expect(profileImageURL(media(1) as never)).toContain("/api/media/file/1-square.webp")
    expect(profileImageURL(media(2, null) as never)).toContain("/api/media/file/2.webp")
  })

  it("is null for an unresolved or missing image", () => {
    expect(profileImageURL(5)).toBeNull()
    expect(profileImageURL(null)).toBeNull()
    expect(profileImageURL(undefined)).toBeNull()
  })
})

describe("profileImagesFor", () => {
  it("looks up every unresolved profile image in one query", async () => {
    const { find, req } = reqWith([media(10), media(11)])

    const images = await profileImagesFor(
      [
        { id: 1, profileImage: 10 },
        { id: 2, profileImage: 11 },
        { id: 3, profileImage: 10 },
        { id: 4, profileImage: null },
        { id: 5 },
      ],
      req,
    )

    expect(find).toHaveBeenCalledOnce()
    expect(find.mock.calls[0]![0]).toMatchObject({
      collection: "media",
      where: { id: { in: ["10", "11"] } },
    })
    expect([...images.keys()]).toEqual(["1", "3", "2"])
    expect(images.get("1")).toContain("10-square.webp")
    expect(images.get("2")).toContain("11-square.webp")
    expect(images.get("3")).toContain("10-square.webp")
  })

  it("uses an already populated image without a query", async () => {
    const { find, req } = reqWith([])

    const images = await profileImagesFor([{ id: 1, profileImage: media(10) }], req)

    expect(find).not.toHaveBeenCalled()
    expect(images.get("1")).toContain("10-square.webp")
  })

  it("leaves out users whose image is gone", async () => {
    const { req } = reqWith([])

    expect((await profileImagesFor([{ id: 1, profileImage: 99 }], req)).size).toBe(0)
  })
})
