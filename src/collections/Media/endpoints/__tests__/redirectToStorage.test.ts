import type { PayloadRequest } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { redirectToStorage } from "../redirectToStorage"

const BUCKET = "https://project.supabase.co/storage/v1/object/public/bucket/fc546ba6"

const media = {
  id: 9,
  filename: "putinpuppet.webp",
  url: `${BUCKET}/putinpuppet.webp`,
  sizes: {
    thumbnail: { filename: "putinpuppet-300x172.webp", url: `${BUCKET}/putinpuppet-300x172.webp` },
    large: { filename: "putinpuppet-1400x801.webp", url: `${BUCKET}/putinpuppet-1400x801.webp` },
  },
}

const find = vi.fn()
const req = {
  payload: {
    find,
    collections: {
      media: { config: { upload: { imageSizes: [{ name: "thumbnail" }, { name: "large" }] } } },
    },
  },
} as unknown as PayloadRequest

const handle = (filename: string, extra: object = {}) =>
  redirectToStorage(req, { params: { filename, ...extra } })

beforeEach(() => {
  vi.stubEnv("USE_LOCAL_STORAGE", "false")
  find.mockResolvedValue({ docs: [media] })
})

afterEach(() => {
  vi.unstubAllEnvs()
  find.mockReset()
})

describe("redirectToStorage", () => {
  it.each([
    ["the original", "putinpuppet.webp"],
    ["a size", "putinpuppet-1400x801.webp"],
  ])("sends %s to its bucket URL for good", async (_name, filename) => {
    const response = await handle(filename)

    expect(response?.status).toBe(308)
    expect(response?.headers.get("Location")).toBe(`${BUCKET}/${filename}`)
  })

  it("looks the name up as the original or any size, as readers may see it", async () => {
    await handle("putinpuppet-300x172.webp")

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "media",
        overrideAccess: false,
        req,
        where: {
          or: [
            { filename: { equals: "putinpuppet-300x172.webp" } },
            { "sizes.thumbnail.filename": { equals: "putinpuppet-300x172.webp" } },
            { "sizes.large.filename": { equals: "putinpuppet-300x172.webp" } },
          ],
        },
      }),
    )
  })

  it("answers 404 for a file no media has", async () => {
    find.mockResolvedValue({ docs: [] })

    expect((await handle("gone.webp"))?.status).toBe(404)
  })

  it("answers 404 when the media has no bucket URL", async () => {
    find.mockResolvedValue({ docs: [{ ...media, url: "/media/putinpuppet.webp" }] })

    expect((await handle("putinpuppet.webp"))?.status).toBe(404)
  })

  it("leaves local storage and client uploads to Payload", async () => {
    expect(await handle("putinpuppet.webp", { clientUploadContext: {} })).toBeUndefined()
    vi.stubEnv("USE_LOCAL_STORAGE", "true")
    expect(await handle("putinpuppet.webp")).toBeUndefined()
    expect(find).not.toHaveBeenCalled()
  })
})
