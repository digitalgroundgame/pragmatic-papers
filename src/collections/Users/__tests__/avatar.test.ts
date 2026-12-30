import { createHash } from "node:crypto"

import type { PayloadRequest } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import {
  avatarSources,
  gravatarOnCreate,
  gravatarURL,
  profileImageURL,
  storeProfileImageURL,
  updateProfileImageURLs,
} from "../avatar"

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

describe("avatarSources", () => {
  it("puts the profile image first, then the saved avatar", () => {
    expect(
      avatarSources({
        profileImage: {
          id: 1,
          url: "/media/ada.jpg",
          sizes: { square: { url: "/media/ada-square.jpg" } },
        } as never,
        avatarUrl: "https://cdn.discordapp.com/a.png",
      }),
    ).toEqual(["/media/ada-square.jpg", "https://cdn.discordapp.com/a.png"])
  })

  it("lists a picture once, and skips what's missing, with no Gravatar of its own", () => {
    const image = { id: 1, url: "/media/ada.jpg", sizes: { square: { url: null } } } as never
    expect(avatarSources({ profileImage: image, avatarUrl: "/media/ada.jpg" })).toEqual([
      "/media/ada.jpg",
    ])
    expect(avatarSources({ profileImage: 5, avatarUrl: null })).toEqual([])
  })
})

describe("storeProfileImageURL", () => {
  it("stores the new image's URL when the image changes", async () => {
    const { findByID, result } = store({ profileImage: 10 }, { profileImage: 9 })
    expect((await result).avatarUrl).toContain("10-square.webp")
    expect(findByID.mock.calls[0]![0]).toMatchObject({ collection: "media", id: 10 })
  })

  it("loads the upload's folder, which S3 URLs are built from", async () => {
    const { findByID, result } = store({ profileImage: 10 })
    await result
    expect(findByID.mock.calls[0]![0]).toMatchObject({
      select: { filename: true, _objectKey: true },
    })
  })

  it("replaces a linked account's picture with the profile image on any save", async () => {
    const { result } = store(
      { name: "Ada" },
      { profileImage: 10, avatarUrl: "https://cdn.discordapp.com/a.png" },
    )
    expect((await result).avatarUrl).toContain("10-square.webp")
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

describe("gravatarURL", () => {
  it("hashes the trimmed, lowercased address and asks for a 404 when there's none", () => {
    const hash = createHash("sha256").update("ada@example.com").digest("hex")
    expect(gravatarURL("  Ada@Example.com ")).toBe(
      `https://www.gravatar.com/avatar/${hash}?s=160&r=g&d=404`,
    )
  })
})

describe("gravatarOnCreate", () => {
  afterEach(() => vi.unstubAllGlobals())

  const run = (
    data: Partial<User>,
    operation: "create" | "update" = "create",
    context: Record<string, unknown> = {},
  ) =>
    gravatarOnCreate({
      context,
      data,
      operation,
      req: {},
    } as unknown as Parameters<typeof gravatarOnCreate>[0]) as Promise<Partial<User>>

  it("starts a new account with its address's Gravatar, when there is one", async () => {
    const fetch = vi.fn(async (_url: string, _init?: object) => new Response(null, { status: 200 }))
    vi.stubGlobal("fetch", fetch)
    const result = await run({ email: "ada@example.com" })
    expect(result.avatarUrl).toBe(gravatarURL("ada@example.com"))
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: "HEAD" })
  })

  it("leaves it empty when the address has no Gravatar, or Gravatar can't be reached", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }))
    expect((await run({ email: "ada@example.com" })).avatarUrl).toBeUndefined()
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline")
    })
    expect((await run({ email: "ada@example.com" })).avatarUrl).toBeUndefined()
  })

  it("never looks on a later save, past a picture the account already has, or when skipped", async () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    await run({ email: "ada@example.com", avatarUrl: null }, "update")
    await run({ email: "ada@example.com", avatarUrl: "https://cdn.discordapp.com/a.png" })
    await run({ email: "ada@example.com", profileImage: 10 })
    await run({ email: "ada@example.com" }, "create", { skipGravatar: true })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("updateProfileImageURLs", () => {
  const run = (operation: "create" | "update") => {
    const update = vi.fn(async (_args: object) => ({ docs: [] }))
    const req = { payload: { update } } as unknown as PayloadRequest
    const doc = media(10)
    const result = updateProfileImageURLs({
      doc,
      operation,
      req,
    } as unknown as Parameters<typeof updateProfileImageURLs>[0])
    return { update, doc, result }
  }

  it("writes a saved file's URL to the users whose profile image it is", async () => {
    const { update, doc, result } = run("update")
    expect(await result).toBe(doc)
    expect(update.mock.calls[0]![0]).toMatchObject({
      collection: "users",
      where: {
        profileImage: { equals: 10 },
        avatarUrl: { not_equals: profileImageURL(doc as never) },
      },
      data: { avatarUrl: profileImageURL(doc as never) },
      overrideAccess: true,
    })
  })

  it("does nothing for a new file, which nobody uses yet", async () => {
    const { update } = run("create")
    expect(update).not.toHaveBeenCalled()
  })
})
