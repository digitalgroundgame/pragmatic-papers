import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  revalidatePath,
  revalidateTag,
  createMissingStarterPages,
  seedAchievements,
  seedDemoAvatars,
  setDefaultRewards,
  syncRepoDocs,
} = vi.hoisted(() => ({
  seedDemoAvatars: vi.fn(),
  setDefaultRewards: vi.fn(),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  createMissingStarterPages: vi.fn(),
  seedAchievements: vi.fn(),
  syncRepoDocs: vi.fn(),
}))
const payload = { logger: { error: vi.fn() } }

vi.mock("next/cache", () => ({ revalidatePath, revalidateTag }))
vi.mock("@/collections/Pages/starterPages", () => ({ createMissingStarterPages }))
vi.mock("@/collections/OwnedPieces/defaultRewards", () => ({ setDefaultRewards }))
vi.mock("@/plugins/readerAchievements", () => ({
  readerAchievements: { seed: seedAchievements },
}))
vi.mock("@/endpoints/seed/demoAvatars", () => ({ seedDemoAvatars }))
vi.mock("@/plugins/docs/syncRepoDocs", () => ({ syncRepoDocs }))
vi.mock("@/data/payload", () => ({ getPayloadClient: async () => payload }))

const { POST } = await import("../route")

const request = (authorization?: string, query = ""): Request =>
  new Request(`http://localhost/next/revalidate-all${query}`, {
    method: "POST",
    headers: authorization ? { authorization } : {},
  })

describe("POST /next/revalidate-all", () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
    vi.stubEnv("PAYLOAD_SECRET", "s3cret")
    vi.clearAllMocks()
    createMissingStarterPages.mockResolvedValue(["feeds"])
    seedAchievements.mockResolvedValue(["Early member"])
    seedDemoAvatars.mockResolvedValue("created")
    setDefaultRewards.mockResolvedValue(undefined)
    syncRepoDocs.mockResolvedValue({ created: ["footnotes"] })
  })

  it("creates the starter pages and achievements, syncs the repo's help docs, then throws away every prerendered route", async () => {
    const response = await POST(request("Bearer s3cret"))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      revalidated: true,
      pages: { created: ["feeds"] },
      achievements: { created: ["Early member"] },
      docs: { created: ["footnotes"] },
    })
    expect(seedAchievements).toHaveBeenCalledExactlyOnceWith(payload)
    expect(setDefaultRewards).toHaveBeenCalledExactlyOnceWith(payload)
    expect(seedAchievements.mock.invocationCallOrder[0]).toBeLessThan(
      setDefaultRewards.mock.invocationCallOrder[0]!,
    )
    expect(syncRepoDocs).toHaveBeenCalledExactlyOnceWith(payload)
    expect(syncRepoDocs.mock.invocationCallOrder[0]).toBeLessThan(
      revalidatePath.mock.invocationCallOrder[0]!,
    )
    expect(createMissingStarterPages).toHaveBeenCalledExactlyOnceWith(payload)
    expect(createMissingStarterPages.mock.invocationCallOrder[0]).toBeLessThan(
      revalidatePath.mock.invocationCallOrder[0]!,
    )
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout")
  })

  it("only throws pages away where another deploy seeds the database", async () => {
    vi.stubEnv("DEPLOY_SEED", "false")
    vi.stubEnv("OPEN_NEXT_BUILD_ID", "build-1")
    const response = await POST(request("Bearer s3cret"))

    await expect(response.json()).resolves.toEqual({
      revalidated: true,
      seeded: false,
      build: "build-1",
    })
    expect(createMissingStarterPages).not.toHaveBeenCalled()
    expect(seedAchievements).not.toHaveBeenCalled()
    expect(syncRepoDocs).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout")
  })

  it("skips the deploy's seeding for a save", async () => {
    const response = await POST(request("Bearer s3cret", "?save=1&path=/articles/a"))

    await expect(response.json()).resolves.toEqual({ revalidated: true })
    expect(createMissingStarterPages).not.toHaveBeenCalled()
    expect(seedAchievements).not.toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout")
  })

  it("revalidates only what a save names, as the save did at the origin", async () => {
    const response = await POST(
      request(
        "Bearer s3cret",
        "?save=1&path=/articles/a&next=1&next-path=/articles/a&next-path=evil&next-tag=articles-sitemap",
      ),
    )

    await expect(response.json()).resolves.toEqual({
      revalidated: true,
      paths: ["/articles/a"],
      tags: ["articles-sitemap"],
    })
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith("/articles/a")
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("articles-sitemap", "max")
    expect(createMissingStarterPages).not.toHaveBeenCalled()
  })

  it("revalidates every page of a route the save names by its pattern", async () => {
    await POST(
      request(
        "Bearer s3cret",
        `?save=1&shared=1&next=1&next-path=/&next-path=${encodeURIComponent("/(frontend)/topics/[slug]")}`,
      ),
    )

    expect(revalidatePath.mock.calls).toEqual([["/"], ["/(frontend)/topics/[slug]", "page"]])
  })

  it("revalidates nothing in Next's cache for a save that revalidated nothing there", async () => {
    await POST(request("Bearer s3cret", "?save=1&path=/interactives/a&next=1"))

    expect(revalidatePath).not.toHaveBeenCalled()
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it("still revalidates when creating the starter achievements fails, and logs it", async () => {
    seedAchievements.mockRejectedValue(new Error("down"))
    const response = await POST(request("Bearer s3cret"))

    await expect(response.json()).resolves.toMatchObject({ achievements: { created: null } })
    expect(payload.logger.error).toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledOnce()
  })

  it("still revalidates when setting what achievements give fails, and logs it", async () => {
    setDefaultRewards.mockRejectedValue(new Error("down"))
    expect((await POST(request("Bearer s3cret"))).status).toBe(200)
    expect(payload.logger.error).toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledOnce()
  })

  it.each([
    ["staging", 1],
    ["production", 0],
    ["preview", 0],
    ["", 0],
  ])("uploads the demo avatars on staging only (BUILD_ENV=%j)", async (env, times) => {
    vi.stubEnv("BUILD_ENV", env)
    await POST(request("Bearer s3cret"))

    expect(seedDemoAvatars).toHaveBeenCalledTimes(times)
  })

  it("leaves the demo avatars to a deploy, not a save", async () => {
    vi.stubEnv("BUILD_ENV", "staging")
    await POST(request("Bearer s3cret", "?save=1"))

    expect(seedDemoAvatars).not.toHaveBeenCalled()
  })

  it("still revalidates when uploading the demo avatars fails, and logs it", async () => {
    vi.stubEnv("BUILD_ENV", "staging")
    seedDemoAvatars.mockRejectedValue(new Error("down"))
    const response = await POST(request("Bearer s3cret"))

    expect(response.status).toBe(200)
    expect(payload.logger.error).toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledOnce()
  })

  it("still revalidates when syncing the docs fails, and logs it", async () => {
    syncRepoDocs.mockRejectedValue(new Error("down"))
    const response = await POST(request("Bearer s3cret"))

    await expect(response.json()).resolves.toMatchObject({ docs: null })
    expect(payload.logger.error).toHaveBeenCalled()
    expect(revalidatePath).toHaveBeenCalledOnce()
  })

  it.each([
    ["no header", undefined],
    ["the wrong secret", "Bearer nope"],
    ["the secret without the Bearer scheme", "s3cret"],
    ["a prefix of the secret", "Bearer s3cre"],
  ])("refuses a request with %s", async (_, authorization) => {
    const response = await POST(request(authorization))

    expect(response.status).toBe(401)
    expect(createMissingStarterPages).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("refuses everything when PAYLOAD_SECRET is unset", async () => {
    vi.stubEnv("PAYLOAD_SECRET", "")

    expect((await POST(request("Bearer "))).status).toBe(401)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
